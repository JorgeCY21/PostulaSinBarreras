import hashlib
import io
import json
import re
import unicodedata

from pypdf import PdfReader

from app.domain import Procedure

MAX_BYTES = 10 * 1024 * 1024
PROMPT_VERSION = "8"
EXTRACTOR_VERSION = "pypdf-textract-1"


class InvalidPDF(ValueError):
    pass


def extract_pages(data, recover_pages=None):
    if len(data) > MAX_BYTES:
        raise InvalidPDF("El PDF supera los 10 MB.")
    if not data.startswith(b"%PDF-"):
        raise InvalidPDF("El archivo debe ser un PDF válido.")
    try:
        reader = PdfReader(io.BytesIO(data), strict=True)
        if reader.is_encrypted or not 1 <= len(reader.pages) <= 30:
            raise InvalidPDF("Usa un PDF sin clave y con un máximo de 30 páginas.")
        pages = [page.extract_text() for page in reader.pages]
    except InvalidPDF:
        raise
    except Exception as exc:
        raise InvalidPDF("No pudimos leer el PDF.") from exc
    if recover_pages is not None and any(not page.strip() for page in pages):
        pages = recover_pages(pages)
    if not any(page.strip() for page in pages):
        raise InvalidPDF(
            "El PDF no contiene texto seleccionable. Usa las bases digitales."
        )
    if sum(map(len, pages)) > 60_000:
        raise InvalidPDF("El PDF contiene demasiado texto para este análisis.")
    return pages


def digest(data):
    return hashlib.sha256(data).hexdigest()


def cache_key(data, model_config):
    config = json.dumps(
        ["1.0", PROMPT_VERSION, EXTRACTOR_VERSION, model_config], sort_keys=True
    )
    return digest(f"{digest(data)}:{config}".encode())


def normalize(text):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", text)).strip()


def verify(procedure, pages):
    def matches(source):
        quote = normalize(source.excerpt)
        return (
            bool(quote)
            and source.page <= len(pages)
            and quote in normalize(pages[source.page - 1])
        )

    for item in procedure.requirements:
        if (
            item.verification_status != "NEEDS_REVIEW"
            and item.sources
            and all(map(matches, item.sources))
        ):
            item.verification_status = "TEXT_MATCHED"
        else:
            item.verification_status = "NEEDS_REVIEW"
    verified = [date for date in procedure.dates if all(map(matches, date.sources))]
    if len(verified) < len(procedure.dates):
        procedure.warnings = procedure.warnings[:29] + [
            "Hay fechas que requieren revisión en las bases."
        ]
    procedure.dates = verified
    return procedure


def compile_procedure(pages, output):
    procedure = Procedure.model_validate_json(output)
    for item in procedure.requirements:
        if item.verification_status == "TEXT_MATCHED":
            raise ValueError("El modelo no puede declarar citas verificadas")
    return verify(procedure, pages)
