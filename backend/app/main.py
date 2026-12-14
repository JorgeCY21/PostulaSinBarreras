import hmac
import logging
import os
import secrets
import time
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response

from app.attachments import (
    ATTACHMENT_TTL_SECONDS,
    MAX_ATTACHMENT_BYTES,
    MAX_SESSION_ATTACHMENTS,
    inspect_attachment,
)
from app.compiler import InvalidPDF, digest, extract_document_links
from app.domain import (
    Closed,
    Key,
    Scalar,
    Stage,
    build_route,
    can_prepare,
    summarize_progress,
)
from app.local import FIXTURES, LocalStore

app = FastAPI(title="PostulaSinBarreras", version="1.0")
logger = logging.getLogger(__name__)
api = "/api/v1"
cloud = os.getenv("APP_ENV", "local") == "aws"
if cloud:
    from mangum import Mangum

    from app.aws import AwsStore

    store = AwsStore()
    handler = Mangum(app, lifespan="off")
else:
    store = LocalStore()

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)
Auth = Annotated[str | None, Header(alias="Authorization")]


def fail(status, code, message):
    raise HTTPException(status, {"code": code, "message": message})


@app.exception_handler(HTTPException)
async def app_error(request, error):
    detail = (
        error.detail
        if isinstance(error.detail, dict)
        else {
            "code": "HTTP_ERROR",
            "message": str(error.detail),
        }
    )
    return JSONResponse(
        {"error": {**detail, "request_id": str(uuid4())}}, status_code=error.status_code
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request, error):
    return JSONResponse(
        {
            "error": {
                "code": "INVALID_REQUEST",
                "message": "Revisa los datos enviados.",
                "request_id": str(uuid4()),
            }
        },
        status_code=400,
    )


@app.exception_handler(Exception)
async def unexpected_error(request, error):
    request_id = str(uuid4())
    logger.error("request_failed id=%s type=%s", request_id, type(error).__name__)
    return JSONResponse(
        {
            "error": {
                "code": "SERVICE_ERROR",
                "message": "Intenta de nuevo en unos momentos.",
                "request_id": request_id,
            }
        },
        status_code=503,
    )


class Start(Closed):
    procedure_id: Key
    version: Key


class Revision(Closed):
    revision: int


class Answers(Revision):
    answers: dict[Key, Scalar | None]


class UpdateRequirement(Revision):
    status: Literal["PENDING", "IN_PROGRESS", "COMPLETED"]


class Position(Revision):
    current_step: Key


class StageConfirmation(Revision):
    confirmed: bool


class Audio(Closed):
    requirement_id: Key


def private_job(job_id):
    job = store.upload_job(job_id) if cloud and job_id else None
    if not job or "upload_token_hash" not in job or job["expires_at"] <= time.time():
        fail(404, "UPLOAD_NOT_FOUND", "Esta carga no está disponible.")
    return job


def authorized_upload(authorization):
    value = (
        authorization.removeprefix("Bearer ")
        if authorization and authorization.startswith("Bearer ")
        else ""
    )
    job_id, _, token = value.partition(".")
    if len(job_id) != 36 or len(token) != 43:
        fail(404, "UPLOAD_NOT_FOUND", "Esta carga no está disponible.")
    job = private_job(job_id)
    if not hmac.compare_digest(job["upload_token_hash"], digest(token.encode())):
        fail(404, "UPLOAD_NOT_FOUND", "Esta carga no está disponible.")
    return job


def lookup(procedure_id, version, job=None):
    private = bool(
        job
        and job["status"] == "READY"
        and job["procedure_id"] == procedure_id
        and job["version"] == version
    )
    result = (
        store.procedure(procedure_id, version, private=True)
        if private
        else store.procedure(procedure_id, version)
    )
    if result is None:
        fail(404, "PROCEDURE_NOT_FOUND", "Convocatoria no disponible.")
    return result


def session_procedure(data):
    job = private_job(data["upload_job_id"]) if data.get("upload_job_id") else None
    return lookup(data["procedure_id"], data["version"], job)[0]


def get_session(session_id, auth):
    if not auth or not auth.startswith("Bearer "):
        fail(401, "SESSION_TOKEN_REQUIRED", "Se necesita autorización para continuar.")
    data = store.get(session_id)
    token = digest(auth[7:].encode())
    if (
        not data
        or not hmac.compare_digest(data["token_hash"], token)
        or data["expires_at"] <= time.time()
    ):
        fail(404, "SESSION_NOT_FOUND", "Esta sesión ya no está disponible.")
    return data


def view(session_id, data, procedure):
    route, progress = build_route(
        procedure, data["answers"], data["completion"], data.get("confirmed_stages", [])
    )
    gates = {gate.stage: gate.source for gate in procedure.stage_gates}
    stages = {}
    for item in route:
        stages.setdefault(item["stage"], []).append(item)
    return {
        "session_id": session_id,
        "procedure_id": data["procedure_id"],
        "version": data["version"],
        "answers": data["answers"],
        "current_step": data["current_step"],
        "revision": data["revision"],
        "expires_at": data["expires_at"],
        "route": route,
        "progress": progress,
        "stages": [
            {
                "id": stage,
                "locked": items[0]["stage_locked"],
                "gate": gates.get(stage),
                "progress": summarize_progress(items, include_locked=True),
            }
            for stage, items in stages.items()
        ],
        "attachments": {
            rid: {name: value for name, value in item.items() if name != "key"}
            for rid, item in data.get("attachments", {}).items()
            if item["expires_at"] > time.time()
        },
    }


def commit(session_id, data, previous, procedure):
    data["revision"] += 1
    if not store.save(session_id, data, previous):
        fail(
            409,
            "REVISION_CONFLICT",
            "El progreso cambió en otra pestaña. Actualiza e inténtalo otra vez.",
        )
    return view(session_id, data, procedure)


def editable(session_id, authorization, revision):
    data = get_session(session_id, authorization)
    if data["revision"] != revision:
        fail(
            409,
            "REVISION_CONFLICT",
            "El progreso cambió en otra pestaña. Actualiza e inténtalo otra vez.",
        )
    procedure = session_procedure(data)
    return data, procedure


@app.get(api + "/health")
def health():
    return {"status": "ok", "mode": store.mode}


@app.get(api + "/procedures")
def catalog(limit: int = Query(20, ge=1, le=50), cursor: str | None = None):
    items, next_cursor = store.catalog(limit, cursor)
    return {"items": items, "next_cursor": next_cursor}


@app.post(api + "/public-uploads", status_code=202)
async def public_upload(request: Request):
    if not cloud:
        fail(
            503,
            "UPLOAD_UNAVAILABLE",
            "La carga de PDF está disponible en la demo en AWS.",
        )
    if request.headers.get("content-type") != "application/pdf":
        fail(415, "INVALID_PDF", "Selecciona un archivo PDF.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 2 * 1024 * 1024:
            fail(413, "PDF_TOO_LARGE", "El PDF debe pesar como máximo 2 MB.")
        body.extend(chunk)
    if not body.startswith(b"%PDF-"):
        fail(400, "INVALID_PDF", "El archivo no tiene un encabezado PDF válido.")
    job_id = str(uuid4())
    token = secrets.token_urlsafe(32)
    await run_in_threadpool(
        store.submit_pdf, job_id, digest(token.encode()), bytes(body)
    )
    return {"token": f"{job_id}.{token}", "status": "PENDING"}


@app.get(api + "/public-uploads/current")
def upload_status(authorization: Auth = None):
    job = authorized_upload(authorization)
    return {
        key: job[key]
        for key in ("status", "safe_error", "procedure_id", "version")
        if key in job
    }


@app.get(api + "/procedures/{procedure_id}/versions/{version}")
def details(procedure_id: str, version: str, authorization: Auth = None):
    job = authorized_upload(authorization) if authorization else None
    procedure, status = lookup(procedure_id, version, job)
    return {**procedure.model_dump(exclude={"document_links"}), "status": status}


@app.get(api + "/procedures/{procedure_id}/versions/{version}/source")
def source(procedure_id: str, version: str, authorization: Auth = None):
    job = authorized_upload(authorization) if authorization else None
    lookup(procedure_id, version, job)
    if (
        job
        and job["status"] == "READY"
        and (job["procedure_id"], job["version"]) == (procedure_id, version)
    ):
        return {"url": store.signed(job["source_key"])}
    return {"url": store.source(procedure_id, version)}


@app.get(api + "/procedures/{procedure_id}/versions/{version}/source-links")
def source_links(procedure_id: str, version: str, authorization: Auth = None):
    job = authorized_upload(authorization) if authorization else None
    procedure, _ = lookup(procedure_id, version, job)
    links = procedure.document_links
    if links is None:
        private = bool(
            job
            and job["status"] == "READY"
            and (job["procedure_id"], job["version"]) == (procedure_id, version)
        )
        links = extract_document_links(
            store.source_pdf(procedure_id, version, private=private)
        )
    return {"links": links}


if not cloud:

    @app.get(api + "/procedures/{procedure_id}/versions/{version}/source/file")
    def local_source(procedure_id: str, version: str):
        lookup(procedure_id, version)
        return FileResponse(
            FIXTURES / "bases-horizonte.pdf", media_type="application/pdf"
        )


@app.post(api + "/sessions", status_code=201)
def start(body: Start, authorization: Auth = None):
    job = authorized_upload(authorization) if authorization else None
    procedure, _ = lookup(body.procedure_id, body.version, job)
    token = secrets.token_urlsafe(32)
    session_id = str(uuid4())
    data = {
        **body.model_dump(),
        "token_hash": digest(token.encode()),
        "answers": {},
        "completion": {},
        "revision": 0,
        "current_step": None,
        "expires_at": int(time.time())
        + int(os.getenv("SESSION_TTL_SECONDS", "2592000")),
    }
    if (
        job
        and job["status"] == "READY"
        and (job["procedure_id"], job["version"]) == (body.procedure_id, body.version)
    ):
        data["upload_job_id"] = job["job_id"]
        data["expires_at"] = min(data["expires_at"], int(job["expires_at"]))
    store.save(session_id, data)
    return {**view(session_id, data, procedure), "token": token}


@app.get(api + "/sessions/{session_id}")
def session(session_id: str, authorization: Auth = None):
    data = get_session(session_id, authorization)
    procedure = session_procedure(data)
    return view(session_id, data, procedure)


@app.put(api + "/sessions/{session_id}/answers")
def answer(session_id: str, body: Answers, authorization: Auth = None):
    data, procedure = editable(session_id, authorization, body.revision)
    questions = {question.id: question for question in procedure.questions}
    if any(
        key not in questions or value is not None and not questions[key].accepts(value)
        for key, value in body.answers.items()
    ):
        fail(422, "INVALID_ANSWER", "Alguna respuesta no corresponde a la pregunta.")
    data["answers"] = {
        key: value for key, value in body.answers.items() if value is not None
    }
    return commit(session_id, data, body.revision, procedure)


@app.patch(api + "/sessions/{session_id}/requirements/{rid}")
def update_requirement(
    session_id: str, rid: str, body: UpdateRequirement, authorization: Auth = None
):
    data, procedure = editable(session_id, authorization, body.revision)
    route, _ = build_route(
        procedure, data["answers"], data["completion"], data.get("confirmed_stages", [])
    )
    if not any(item["id"] == rid and can_prepare(item) for item in route):
        fail(
            422,
            "INVALID_REQUIREMENT",
            "Este paso requiere confirmación o no aplica a tu perfil.",
        )
    data["completion"][rid] = body.status
    return commit(session_id, data, body.revision, procedure)


@app.patch(api + "/sessions/{session_id}/stages/{stage}")
def confirm_stage(
    session_id: str, stage: Stage, body: StageConfirmation, authorization: Auth = None
):
    data, procedure = editable(session_id, authorization, body.revision)
    if not any(gate.stage == stage for gate in procedure.stage_gates):
        fail(422, "NO_STAGE_GATE", "Esta etapa no requiere confirmar un pase oficial.")
    confirmed = set(data.get("confirmed_stages", []))
    if body.confirmed:
        confirmed.add(stage)
    else:
        confirmed.discard(stage)
    data["confirmed_stages"] = sorted(confirmed)
    return commit(session_id, data, body.revision, procedure)


@app.patch(api + "/sessions/{session_id}/position")
def position(session_id: str, body: Position, authorization: Auth = None):
    data, procedure = editable(session_id, authorization, body.revision)
    if not any(item.id == body.current_step for item in procedure.requirements):
        fail(404, "STEP_NOT_FOUND", "El paso no está disponible.")
    data["current_step"] = body.current_step
    return commit(session_id, data, body.revision, procedure)


@app.post(api + "/sessions/{session_id}/audio")
def audio(session_id: str, body: Audio, authorization: Auth = None):
    data = get_session(session_id, authorization)
    procedure = session_procedure(data)
    item = next(
        (item for item in procedure.requirements if item.id == body.requirement_id),
        None,
    )
    if item is None:
        fail(404, "STEP_NOT_FOUND", "El paso no está disponible.")
    if not cloud:
        return {"status": "UNAVAILABLE_LOCAL"}
    return {"audio_url": store.audio(item.instruction_for_audio(), session_id)}


def cleanup_attachment(attachment):
    if attachment:
        try:
            store.delete_attachment(attachment["key"])
        except Exception:  # noqa: BLE001 - deletion is best-effort after committing the new session state.
            logger.warning("attachment_cleanup_pending")


@app.put(api + "/sessions/{session_id}/requirements/{rid}/attachment")
async def attach_requirement(
    session_id: str,
    rid: str,
    request: Request,
    revision: int = Query(ge=0),
    consent: bool = Query(),
    authorization: Auth = None,
):
    data, procedure = await run_in_threadpool(
        editable, session_id, authorization, revision
    )
    route, _ = build_route(
        procedure, data["answers"], data["completion"], data.get("confirmed_stages", [])
    )
    item = next(
        (
            item
            for item in route
            if item["id"] == rid and item["type"] == "DOCUMENT" and can_prepare(item)
        ),
        None,
    )
    if item is None:
        fail(
            422,
            "ATTACHMENT_REQUIREMENT",
            "Solo puedes adjuntar a un requisito de documento de tu ruta.",
        )
    if not consent:
        fail(400, "ATTACHMENT_CONSENT", "Confirma que autorizas la revisión del PDF.")
    entries = data.get("attachments", {})
    previous = entries.get(rid)
    entries = {
        key: entry
        for key, entry in entries.items()
        if entry["expires_at"] > time.time()
    }
    if rid not in entries and len(entries) >= MAX_SESSION_ATTACHMENTS:
        fail(409, "ATTACHMENT_LIMIT", "Tu sesión admite hasta 10 adjuntos activos.")
    if request.headers.get("content-type") != "application/pdf":
        fail(415, "INVALID_PDF", "Selecciona un archivo PDF.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_ATTACHMENT_BYTES:
            fail(413, "PDF_TOO_LARGE", "El PDF debe pesar como máximo 2 MB.")
        body.extend(chunk)
    pdf = bytes(body)
    try:
        report = await run_in_threadpool(
            inspect_attachment,
            pdf,
            item["required_fields"]
            if item["verification_status"] == "TEXT_MATCHED"
            else [],
        )
    except InvalidPDF as error:
        fail(422, "ATTACHMENT_PDF", str(error))

    attachment = {
        "key": f"private-attachments/{session_id}/{uuid4()}.pdf",
        "expires_at": min(
            data["expires_at"], int(time.time()) + ATTACHMENT_TTL_SECONDS
        ),
        **report,
    }
    await run_in_threadpool(
        store.put_attachment, attachment["key"], pdf, attachment["expires_at"]
    )
    entries[rid] = attachment
    data["attachments"] = entries
    try:
        result = await run_in_threadpool(commit, session_id, data, revision, procedure)
    except HTTPException as error:
        if error.status_code == 409:
            await run_in_threadpool(cleanup_attachment, attachment)
        raise
    await run_in_threadpool(cleanup_attachment, previous)
    return result


@app.get(api + "/sessions/{session_id}/requirements/{rid}/attachment")
def download_attachment(session_id: str, rid: str, authorization: Auth = None):
    data = get_session(session_id, authorization)
    attachment = data.get("attachments", {}).get(rid)
    if not attachment or attachment["expires_at"] <= time.time():
        fail(404, "ATTACHMENT_NOT_FOUND", "El adjunto no está disponible.")
    pdf = store.get_attachment(attachment["key"])
    if pdf is None:
        fail(404, "ATTACHMENT_NOT_FOUND", "El adjunto no está disponible.")
    return Response(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="documento-adjunto.pdf"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@app.delete(api + "/sessions/{session_id}/requirements/{rid}/attachment")
def remove_attachment(
    session_id: str,
    rid: str,
    revision: int = Query(ge=0),
    authorization: Auth = None,
):
    data, procedure = editable(session_id, authorization, revision)
    previous = data.get("attachments", {}).pop(rid, None)
    if previous is None:
        return view(session_id, data, procedure)
    result = commit(session_id, data, revision, procedure)
    cleanup_attachment(previous)
    return result


@app.delete(api + "/sessions/{session_id}", status_code=204)
def delete(session_id: str, authorization: Auth = None):
    get_session(session_id, authorization)
    removed = store.delete(session_id)
    if removed:
        for attachment in removed.get("attachments", {}).values():
            cleanup_attachment(attachment)
