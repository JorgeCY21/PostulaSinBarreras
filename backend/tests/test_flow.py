from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from pypdf import PdfWriter
from pypdf.annotations import Link

from app import attachments
from app.compiler import (
    InvalidPDF,
    cache_key,
    compile_procedure,
    extract_document_links,
    extract_pages,
)
from app.local import FIXTURES
from app.main import app, store

PREFIX = "/api/v1"
PROC = PREFIX + "/procedures/beca-horizonte/versions/v1"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "path", tmp_path / "test.sqlite3")
    return TestClient(app)


def start(client):
    response = client.post(
        PREFIX + "/sessions", json={"procedure_id": "beca-horizonte", "version": "v1"}
    )
    assert response.status_code == 201
    session = response.json()
    return (
        PREFIX + "/sessions/" + session["session_id"],
        {"Authorization": "Bearer " + session["token"]},
        session,
    )


def private_status(session, requirement):
    return next(
        item["applicability"] for item in session["route"] if item["id"] == requirement
    )


def test_stage_confirmation_and_institution_scope(client, monkeypatch):
    raw = {
        "schema_version": "1.0",
        "title": "Beca",
        "institution": "Institución",
        "questions": [],
        "dates": [],
        "warnings": [],
        "stage_order": ["DOCUMENTS", "EXAM", "INTERVIEW"],
        "stage_gates": [
            {
                "stage": "EXAM",
                "source": {
                    "page": 1,
                    "excerpt": "Solo rinden el examen quienes reciban el aviso de aptitud.",
                },
            }
        ],
        "requirements": [
            {
                "id": "R1",
                "title": "Colegio público",
                "type": "CONDITION",
                "mandatory": True,
                "simple_instruction": "Confirma tu procedencia.",
                "condition": None,
                "stage": "DOCUMENTS",
                "institution_scope": "PUBLIC",
                "sources": [{"page": 1, "excerpt": "Solo colegios públicos."}],
            },
            {
                "id": "R2",
                "title": "Rendir examen",
                "type": "ACTION",
                "mandatory": True,
                "simple_instruction": "Asiste al examen.",
                "condition": None,
                "stage": "EXAM",
                "sources": [{"page": 1, "excerpt": "Examen presencial."}],
                "key_details": [
                    {
                        "label": "Sede",
                        "source": {"page": 1, "excerpt": "Sede Valle, puerta 3."},
                    },
                    {
                        "label": "Aula",
                        "source": {"page": 1, "excerpt": "Aula inventada."},
                    },
                ],
            },
        ],
    }
    import json

    procedure = compile_procedure(
        [
            "Solo colegios públicos. Examen presencial. Sede Valle, puerta 3. "
            "Solo rinden el examen quienes reciban el aviso de aptitud."
        ],
        json.dumps(raw),
    )
    monkeypatch.setattr(store, "procedure", lambda *args: (procedure, "READY"))
    base, headers, session = start(client)
    assert private_status(session, "R1") == "UNDETERMINED"
    assert (
        session["route"][1]["key_details"][0]["source"]["excerpt"]
        == "Sede Valle, puerta 3."
    )
    assert len(session["route"][1]["key_details"]) == 1
    assert session["stages"][1]["locked"]
    assert (
        client.patch(
            base + "/requirements/R2",
            headers=headers,
            json={"revision": 0, "status": "COMPLETED"},
        ).status_code
        == 422
    )
    response = client.put(
        base + "/answers",
        headers=headers,
        json={"revision": 0, "answers": {"institution_type": "PRIVATE"}},
    )
    assert private_status(response.json(), "R1") == "NOT_APPLICABLE"
    response = client.put(
        base + "/answers",
        headers=headers,
        json={"revision": 1, "answers": {"institution_type": "PUBLIC"}},
    )
    assert private_status(response.json(), "R1") == "APPLICABLE"
    response = client.patch(
        base + "/requirements/R1",
        headers=headers,
        json={"revision": 2, "status": "COMPLETED"},
    )
    assert response.json()["stages"][0]["progress"]["percent"] == 100
    assert response.json()["stages"][1]["locked"]
    response = client.patch(
        base + "/stages/EXAM", headers=headers, json={"revision": 3, "confirmed": True}
    )
    assert response.status_code == 200
    assert not response.json()["stages"][1]["locked"]
    response = client.patch(
        base + "/requirements/R2",
        headers=headers,
        json={"revision": 4, "status": "COMPLETED"},
    )
    assert response.json()["stages"][1]["progress"]["percent"] == 100


def test_numbered_stages_survive_sparse_model_output_and_storage():
    import json

    from app.domain import Procedure

    document = "\n".join(
        [
            "Etapa 1. Inscripción y presentación de documentos.",
            "Solo pueden postular estudiantes de instituciones educativas públicas.",
            "Presenta tu constancia de matrícula.",
            "Etapa 2. Revisión de expedientes.",
            "La entidad avisará por correo a los postulantes declarados aptos.",
            "Etapa 3. Examen.",
            "Solo pueden rendir el examen quienes reciban el aviso oficial de aptitud.",
            "Sede Valle, avenida Los Olivos 120, puerta 3, aula B-12.",
            "Etapa 4. Entrevista personal.",
            "Solo pasan a la entrevista quienes aprueben el examen.",
            "El comité evalúa el uso adecuado del lenguaje y la capacidad de adaptación.",
        ]
    )
    raw = {
        "schema_version": "1.0",
        "title": "Beca",
        "institution": None,
        "questions": [],
        "dates": [],
        "warnings": [],
        "requirements": [
            {
                "id": "R1",
                "title": "Constancia",
                "type": "DOCUMENT",
                "mandatory": True,
                "simple_instruction": "Presenta tu constancia de matrícula.",
                "condition": None,
                "sources": [
                    {"page": 1, "excerpt": "Presenta tu constancia de matrícula."}
                ],
            }
        ],
    }
    compiled = compile_procedure([document], json.dumps(raw))
    result = Procedure.model_validate_json(compiled.model_dump_json(exclude_unset=True))
    assert result.stage_order == ["DOCUMENTS", "SCREENING", "EXAM", "INTERVIEW"]
    assert {gate.stage for gate in result.stage_gates} == {"EXAM", "INTERVIEW"}
    assert any(item.institution_scope == "PUBLIC" for item in result.requirements)
    assert result.questions[-1].id == "institution_type"
    for stage, detail in (
        ("EXAM", "puerta 3"),
        ("INTERVIEW", "capacidad de adaptación"),
    ):
        assert any(
            detail in key.source.excerpt
            for item in result.requirements
            if item.stage == stage
            for key in item.key_details
        )


def test_source_links_read_pdf_annotations_and_support_existing_procedures(
    client, monkeypatch
):
    pdf = PdfWriter()
    pdf.add_blank_page(width=200, height=200)
    for url in (
        "https://admision.example.org/portal-postulante",
        "javascript:alert(1)",
        "https://trusted.example.org@other.example.org/",
        "http://127.0.0.1/admin",
    ):
        pdf.add_annotation(0, Link(rect=(0, 0, 20, 20), url=url))
    data = BytesIO()
    pdf.write(data)
    original = data.getvalue()

    monkeypatch.setattr(store, "source_pdf", lambda *args, **kwargs: original)
    response = client.get(PROC + "/source-links")
    assert response.status_code == 200
    assert response.json() == {
        "links": [
            {"url": "https://admision.example.org/portal-postulante", "page": 1},
        ]
    }
    links = extract_document_links(
        original, ["Consulta (www.example.org/certificado)."]
    )
    assert links[-1].url == "https://www.example.org/certificado"
    assert links[-1].page == 1


def test_preparation_counts_requirements_with_unverified_sources(client, monkeypatch):
    procedure, status = store.procedure("beca-horizonte", "v1")
    procedure.requirements[0].verification_status = "NEEDS_REVIEW"
    monkeypatch.setattr(store, "procedure", lambda *args: (procedure, status))
    base, headers, session = start(client)

    assert private_status(session, "REQ-001") == "NEEDS_REVIEW"
    assert session["progress"]["pending"] == 1
    response = client.patch(
        base + "/requirements/REQ-001",
        headers=headers,
        json={"revision": 0, "status": "COMPLETED"},
    )
    assert response.status_code == 200
    assert response.json()["progress"]["completed"] == 1
    assert response.json()["progress"]["needs_review"] == 1

    response = client.patch(
        base + "/requirements/REQ-001",
        headers=headers,
        json={"revision": 1, "status": "PENDING"},
    )
    assert response.status_code == 200
    assert response.json()["progress"]["pending"] == 1


def test_visitor_upload_is_private(client, monkeypatch):
    import time

    from app import main

    jobs = {}
    original_procedure = store.procedure

    def submit(job_id, token_hash, pdf):
        assert pdf.startswith(b"%PDF-")
        jobs[job_id] = {
            "job_id": job_id,
            "upload_token_hash": token_hash,
            "status": "READY",
            "expires_at": int(time.time()) + 60,
            "procedure_id": "proc-private",
            "version": "v1",
            "source_key": "private-sources/sample.pdf",
        }

    def procedure(procedure_id, version, private=False):
        if procedure_id == "proc-private" and private:
            return original_procedure("beca-horizonte", version)
        return original_procedure(procedure_id, version)

    monkeypatch.setattr(main, "cloud", True)
    monkeypatch.setattr(store, "submit_pdf", submit, raising=False)
    monkeypatch.setattr(store, "upload_job", jobs.get, raising=False)
    monkeypatch.setattr(store, "procedure", procedure)
    monkeypatch.setattr(
        store, "signed", lambda key: f"https://example.test/{key}", raising=False
    )

    upload = PREFIX + "/public-uploads"
    pdf_headers = {"Content-Type": "application/pdf"}
    assert (
        client.post(upload, content=b"not a pdf", headers=pdf_headers).status_code
        == 400
    )
    assert (
        client.post(
            upload, content=b"%PDF-" + b"0" * (2 * 1024 * 1024), headers=pdf_headers
        ).status_code
        == 413
    )
    response = client.post(
        upload,
        content=(FIXTURES / "bases-horizonte.pdf").read_bytes(),
        headers=pdf_headers,
    )
    assert response.status_code == 202
    token = response.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert (
        client.get(upload + "/current", headers=headers).json()["procedure_id"]
        == "proc-private"
    )
    assert client.get(upload + "/current").status_code == 404
    wrong = token.split(".")[0] + "." + ("0" * 43)
    assert (
        client.get(
            upload + "/current", headers={"Authorization": f"Bearer {wrong}"}
        ).status_code
        == 404
    )
    path = PREFIX + "/procedures/proc-private/versions/v1"
    assert client.get(path).status_code == 404
    assert client.get(path + "/source").status_code == 404
    assert (
        client.get(path + "/source", headers=headers)
        .json()["url"]
        .endswith("/private-sources/sample.pdf")
    )
    data = {"procedure_id": "proc-private", "version": "v1"}
    assert client.post(PREFIX + "/sessions", json=data).status_code == 404
    session = client.post(PREFIX + "/sessions", json=data, headers=headers).json()
    session_headers = {"Authorization": "Bearer " + session["token"]}
    assert (
        client.get(
            PREFIX + "/sessions/" + session["session_id"], headers=session_headers
        ).status_code
        == 200
    )


def test_same_procedure_two_profiles(client):
    assert (
        client.get(PREFIX + "/procedures").json()["items"][0]["procedure_id"]
        == "beca-horizonte"
    )
    for profile, applies, excluded in [
        ("ENROLLED", "REQ-002", "REQ-003"),
        ("GRADUATED", "REQ-003", "REQ-002"),
    ]:
        base, headers, session = start(client)
        assert private_status(session, applies) == "UNDETERMINED"
        response = client.put(
            base + "/answers",
            headers=headers,
            json={
                "revision": 0,
                "answers": {"academic_status": profile},
            },
        )
        assert response.status_code == 200
        session = response.json()
        assert private_status(session, applies) == "APPLICABLE"
        assert private_status(session, excluded) == "NOT_APPLICABLE"
        assert session["progress"]["applicable"] == 2


def test_session_resume_conflict_audio_and_deletion(client):
    base, headers, _ = start(client)
    assert client.get(base).status_code == 401
    assert (
        client.get(base, headers={"Authorization": "Bearer wrong"}).status_code == 404
    )
    assert (
        client.patch(
            base + "/requirements/REQ-002",
            headers=headers,
            json={
                "revision": 0,
                "status": "COMPLETED",
            },
        ).status_code
        == 422
    )
    result = client.patch(
        base + "/requirements/REQ-001",
        headers=headers,
        json={
            "revision": 0,
            "status": "COMPLETED",
        },
    )
    assert result.status_code == 200
    assert result.json()["progress"]["percent"] == 100
    assert result.json()["progress"]["undetermined"] == 2
    position = {"revision": 1, "current_step": "REQ-001"}
    assert (
        client.patch(base + "/position", headers=headers, json=position).status_code
        == 200
    )
    assert (
        client.patch(base + "/position", headers=headers, json=position).status_code
        == 409
    )
    resumed = TestClient(app).get(base, headers=headers).json()
    assert resumed["progress"]["completed"] == 1
    assert resumed["current_step"] == "REQ-001"
    assert "token_hash" not in resumed
    audio = client.post(
        base + "/audio", headers=headers, json={"requirement_id": "REQ-001"}
    )
    assert audio.json() == {"status": "UNAVAILABLE_LOCAL"}
    assert client.delete(base, headers=headers).status_code == 204
    assert client.get(base, headers=headers).status_code == 404


def test_original_source_and_reference(client):
    source = client.get(PROC + "/source").json()["url"]
    data = client.get(source).content
    assert data.startswith(b"%PDF-")
    details = client.get(PROC).json()
    for item in details["requirements"]:
        assert item["verification_status"] == "TEXT_MATCHED"
    assert details["dates"][0]["literal"] == "31 de enero de 2027"
    assert (
        client.get(source.replace("beca-horizonte", "private-file")).status_code == 404
    )


def test_pipeline_rejects_bad_pdf_and_invalid_model():
    with pytest.raises(InvalidPDF):
        extract_pages(b"hello")
    with pytest.raises(InvalidPDF):
        extract_pages(b"%PDF-1.4\ncorrupt")
    with pytest.raises(ValidationError):
        compile_procedure(["example"], '{"unknown":true}')


def test_fabricated_reference_and_cache_config():
    data = (FIXTURES / "bases-horizonte.pdf").read_bytes()
    model_json = (FIXTURES / "procedure.json").read_text(encoding="utf-8")
    procedure = compile_procedure(extract_pages(data), model_json)
    item = procedure.requirements[0]
    bad_json = model_json.replace(item.sources[0].excerpt, "La cita inventada")
    result = compile_procedure(extract_pages(data), bad_json)
    assert result.requirements[0].verification_status == "NEEDS_REVIEW"
    assert cache_key(data, {"model": "a"}) == cache_key(data, {"model": "a"})
    assert cache_key(data, {"model": "a"}) != cache_key(data, {"model": "b"})


def test_compound_rules_unknown_and_strict_types():
    import json

    from app.domain import Procedure, build_route

    data = json.loads((FIXTURES / "procedure.json").read_text(encoding="utf-8"))
    data["questions"].append(
        {"id": "confirmed", "type": "boolean", "label": "¿Confirmas?"}
    )
    cond = data["requirements"][1]["condition"]
    exists = {"op": "EXISTS", "field": "confirmed"}
    data["requirements"][1]["condition"] = {"op": "AND", "args": [cond, exists]}
    pages = extract_pages((FIXTURES / "bases-horizonte.pdf").read_bytes())
    procedure = compile_procedure(pages, json.dumps(data))
    restored = Procedure.model_validate_json(
        procedure.model_dump_json(exclude_unset=True)
    )
    for answers, expected in [
        ({"academic_status": "ENROLLED"}, "UNDETERMINED"),
        ({"academic_status": "ENROLLED", "confirmed": "true"}, "UNDETERMINED"),
        ({"academic_status": "GRADUATED"}, "NOT_APPLICABLE"),
        ({"academic_status": "ENROLLED", "confirmed": False}, "APPLICABLE"),
    ]:
        route, _ = build_route(restored, answers, {})
        assert (
            next(item for item in route if item["id"] == "REQ-002")["applicability"]
            == expected
        )


def test_cycle_is_rejected():
    import json

    data = json.loads((FIXTURES / "procedure.json").read_text(encoding="utf-8"))
    data["requirements"][0]["dependencies"] = ["REQ-002"]
    data["requirements"][1]["dependencies"] = ["REQ-001"]
    with pytest.raises(ValidationError):
        compile_procedure(["test"], json.dumps(data))


def test_attachment_review_reports_only_labels(monkeypatch):
    monkeypatch.setattr(
        attachments,
        "extract_pages",
        lambda _: ["Matrícula: 2026-A\nMatrícula: 2026-B\nNombre: Texto de prueba"],
    )
    assert attachments.inspect_attachment(b"", ["Matrícula", "Fecha", "Nombre"]) == {
        "detected": ["Matrícula", "Nombre"],
        "not_detected": ["Fecha"],
        "conflicts": ["Matrícula"],
    }


def test_attachment_consent_private_access_replacement_and_session_cleanup(client):
    base, auth, _ = start(client)
    _, other_auth, _ = start(client)
    path = base + "/requirements/REQ-001/attachment"
    document = (FIXTURES / "bases-horizonte.pdf").read_bytes()
    upload = {**auth, "Content-Type": "application/pdf"}

    assert (
        client.put(
            path + "?revision=0&consent=false", headers=upload, content=document
        ).status_code
        == 400
    )
    first = client.put(
        path + "?revision=0&consent=true", headers=upload, content=document
    )
    assert first.status_code == 200
    assert "key" not in first.json()["attachments"]["REQ-001"]
    assert client.get(path, headers=other_auth).status_code == 404
    download = client.get(path, headers=auth)
    assert download.content == document
    assert download.headers["cache-control"] == "no-store"
    assert (
        client.put(
            path + "?revision=0&consent=true", headers=upload, content=document
        ).status_code
        == 409
    )

    second = client.put(
        path + "?revision=1&consent=true", headers=upload, content=document
    )
    assert second.status_code == 200
    assert client.delete(path + "?revision=2", headers=auth).json()["attachments"] == {}
    assert client.get(path, headers=auth).status_code == 404
    assert (
        client.put(
            path + "?revision=3&consent=true", headers=upload, content=document
        ).status_code
        == 200
    )
    assert client.delete(base, headers=auth).status_code == 204
    assert client.get(path, headers=auth).status_code == 404
    with store.connect() as db:
        assert db.execute("SELECT COUNT(*) FROM attachments").fetchone()[0] == 0
