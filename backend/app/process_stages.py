import re
import unicodedata

from app.domain import KeyDetail, Requirement, Source, StageGate, requirement_stage

HEADING = re.compile(r"^(?:etapa|fase)\s*(?:\d+|[ivxlcdm]+)\s*[.):-]?\s*(.+)$")
STAGE_NAMES = (
    ("INTERVIEW", r"entrevista"),
    ("RESULTS", r"resultado|ganador|adjudicacion"),
    ("SCREENING", r"revision|evaluacion curricular|evaluacion de expedientes"),
    ("EXAM", r"examen|prueba|evaluacion de conocimientos"),
    ("DOCUMENTS", r"inscripcion|postulacion|document|expediente|registro"),
)
DETAILS = (
    ("Sede e ingreso", r"\bsede\b|\bpuerta\b|\baula\b|\bpabellon\b|\bavenida\b"),
    ("Fecha y hora", r"\b(?:a las|hora|horario)\b|\b\d{1,2}:\d{2}\b"),
    ("Qué debes llevar", r"\b(?:trae|lleva|portar|llevar|presentarse con)\b"),
    (
        "Criterios de evaluación",
        r"comite.*evalu|criterios? de evaluacion|se evaluara|tomara en cuenta",
    ),
)
PASS = re.compile(
    r"\b(?:solo|unicamente|exclusivamente)\b.*\b(?:apt[oa]s?|aviso|notifi\w*|aprueben|aprob\w*|seleccion\w*|clasific\w*)\b"
)
RESTRICTION = re.compile(
    r"\b(?:solo|unicamente|exclusivamente)\b.{0,110}"
    r"(?:colegios?|escuelas?|institucion(?:es)? educativas?).{0,28}"
    r"\b(public[oa]s?|estatales?|privad[oa]s?|particulares?)\b"
)


def fold(text):
    return "".join(
        char
        for char in unicodedata.normalize("NFKD", text.casefold())
        if not unicodedata.combining(char)
    )


def stage_from_text(text):
    return next(
        (stage for stage, pattern in STAGE_NAMES if re.search(pattern, text)), None
    )


def append_requirement(procedure, key, **fields):
    if len(procedure.requirements) >= 60:
        return None
    ids = {item.id for item in procedure.requirements}
    while key in ids:
        key += "_A"
    item = Requirement(id=key, verification_status="TEXT_MATCHED", **fields)
    procedure.requirements.append(item)
    return item


def enrich_process(procedure, pages):
    """Keep numbered stages, explicit restrictions and operational details from the PDF."""
    sections = {}
    current = None
    for number, page in enumerate(pages, 1):
        for line in page.splitlines():
            line = line.strip()
            if not line or len(line) > 1800:
                continue
            text = fold(line)
            heading = HEADING.match(text)
            if heading:
                current = stage_from_text(heading[1])
                if current:
                    sections.setdefault(current, [])
            source = Source(page=number, excerpt=line)
            if current:
                sections[current].append(source)
            restriction = RESTRICTION.search(text)
            if restriction and not re.search(
                r"public[oa]s?.{0,12}privad|privad[oa]s?.{0,12}public", text
            ):
                scope = (
                    "PRIVATE"
                    if restriction[1].startswith(("privad", "particular"))
                    else "PUBLIC"
                )
                existing = next(
                    (
                        item
                        for item in procedure.requirements
                        if item.institution_scope == scope
                        and item.verification_status == "TEXT_MATCHED"
                    ),
                    None,
                )
                if existing is None:
                    append_requirement(
                        procedure,
                        f"INSTITUTION_{scope}",
                        title="Tipo de institución educativa",
                        type="CONDITION",
                        mandatory=True,
                        condition=None,
                        stage="DOCUMENTS",
                        institution_scope=scope,
                        simple_instruction=line,
                        sources=[source],
                    )

    if not sections:
        return procedure
    procedure.stage_order = list(dict.fromkeys([*sections, *procedure.stage_order]))
    for item in procedure.requirements:
        if item.stage or item.type == "DOCUMENT":
            continue
        candidates = [
            stage
            for stage, lines in sections.items()
            if any(
                cited.page == line.page and fold(cited.excerpt) in fold(line.excerpt)
                for cited in item.sources
                for line in lines
            )
        ]
        if len(candidates) == 1:
            item.stage = candidates[0]

    gated = {gate.stage for gate in procedure.stage_gates}
    for stage, lines in sections.items():
        if stage in {"EXAM", "INTERVIEW"} and stage not in gated:
            gate = next(
                (
                    line
                    for line in lines
                    if PASS.search(fold(line.excerpt))
                    and stage_from_text(fold(line.excerpt)) in {None, stage}
                ),
                None,
            )
            if gate:
                procedure.stage_gates = [
                    *procedure.stage_gates,
                    StageGate(stage=stage, source=gate),
                ]
        items = [
            item for item in procedure.requirements if requirement_stage(item) == stage
        ]
        if stage in {"EXAM", "INTERVIEW"}:
            target = next((item for item in items if item.type == "ACTION"), None)
            if target is None:
                title = (
                    "Rendir el examen" if stage == "EXAM" else "Asistir a la entrevista"
                )
                target = append_requirement(
                    procedure,
                    f"STAGE_{stage}",
                    title=title,
                    type="ACTION",
                    mandatory=True,
                    stage=stage,
                    condition=None,
                    simple_instruction="Consulta las indicaciones de esta etapa en las bases.",
                    sources=[lines[0]],
                )
            if target:
                existing = {
                    (detail.source.page, detail.source.excerpt)
                    for detail in target.key_details
                }
                for line in lines[1:]:
                    label = next(
                        (
                            label
                            for label, pattern in DETAILS
                            if re.search(pattern, fold(line.excerpt))
                        ),
                        None,
                    )
                    if (
                        len(target.key_details) < 8
                        and label
                        and (line.page, line.excerpt) not in existing
                    ):
                        target.key_details = [
                            *target.key_details,
                            KeyDetail(label=label, source=line),
                        ]
                        existing.add((line.page, line.excerpt))
        elif stage in {"SCREENING", "RESULTS"} and not items:
            append_requirement(
                procedure,
                f"STAGE_{stage}",
                title=lines[0].excerpt,
                type="INFORMATION",
                mandatory=False,
                stage=stage,
                condition=None,
                simple_instruction=lines[1].excerpt
                if len(lines) > 1
                else lines[0].excerpt,
                sources=lines[:2],
            )
    return procedure
