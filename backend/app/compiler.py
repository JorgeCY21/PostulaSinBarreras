import hashlib
import io
import json
import re
import unicodedata
from urllib.parse import urlsplit

from pypdf import PdfReader

from app.domain import DocumentLink, Procedure

MAX_BYTES = 10 * 1024 * 1024
PROMPT_VERSION = "8"
EXTRACTOR_VERSION = "pypdf-textract-links-2"


class InvalidPDF(ValueError):
    pass


def pdf_reader(data):
    if len(data) > MAX_BYTES:
        raise InvalidPDF("El PDF supera los 10 MB.")
    if not data.startswith(b"%PDF-"):
        raise InvalidPDF("El archivo debe ser un PDF válido.")
    try:
        reader = PdfReader(io.BytesIO(data), strict=True)
        if reader.is_encrypted or not 1 <= len(reader.pages) <= 30:
            raise InvalidPDF("Usa un PDF sin clave y con un máximo de 30 páginas.")
        return reader
    except InvalidPDF:
        raise
    except Exception as exc:
        raise InvalidPDF("No pudimos leer el PDF.") from exc


def extract_pages(data, recover_pages=None):
    try:
        pages = [page.extract_text() for page in pdf_reader(data).pages]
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


LINK_TEXT = re.compile(r"(?<![\w@:/])(?:https?://|www\.)[^\s<>\x22\x27]+", re.I)
WEB_HOST = re.compile(
    r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)",
    re.I,
)


def public_web_link(value):
    if (
        not isinstance(value, str)
        or len(value) > 2048
        or re.search(r"[\s\\\x00-\x1f\x7f]", value)
    ):
        return None
    if value.lower().startswith("www."):
        value = "https://" + value
    try:
        url = urlsplit(value)
        host = url.hostname or ""
        if (
            url.scheme not in {"http", "https"}
            or url.username is not None
            or url.password is not None
            or not WEB_HOST.fullmatch(host)
            or host.rsplit(".", 1)[-1] in {"local", "localhost", "internal", "test"}
            or url.port not in {None, 80, 443}
        ):
            return None
    except ValueError:
        return None
    return value


def extract_document_links(data, texts=None):
    links = {}
    for number, page in enumerate(pdf_reader(data).pages, 1):
        annotations = page["/Annots"] if "/Annots" in page else []
        for annotation in annotations if isinstance(annotations, list) else []:
            try:
                obj = annotation.get_object()
                action = obj["/A"] if "/A" in obj else {}
                if obj.get("/Subtype") == "/Link" and action.get("/S") == "/URI":
                    url = public_web_link(action.get("/URI"))
                    if url:
                        links[url, number] = DocumentLink(url=url, page=number)
            except (AttributeError, ValueError, TypeError):
                continue
        try:
            text = texts[number - 1] if texts is not None else page.extract_text()
        except Exception:
            text = ""
        for match in LINK_TEXT.finditer(text):
            value = match.group().rstrip(".,;:!?]}")
            while value.endswith(")") and value.count(")") > value.count("("):
                value = value[:-1]
            url = public_web_link(value)
            if url:
                links[url, number] = DocumentLink(url=url, page=number)
        if len(links) >= 50:
            break
    return list(links.values())[:50]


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
    if procedure.document_links is not None:
        raise ValueError("Los enlaces se deben extraer directamente del PDF")
    for item in procedure.requirements:
        if item.verification_status == "TEXT_MATCHED":
            raise ValueError("El modelo no puede declarar citas verificadas")
    return verify(procedure, pages)
