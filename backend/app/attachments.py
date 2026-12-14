from app.compiler import extract_pages, normalize

MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024
ATTACHMENT_TTL_SECONDS = 7 * 24 * 60 * 60
MAX_SESSION_ATTACHMENTS = 10


def inspect_attachment(pdf, required_fields):
    """Compare declared labels with selectable text without retaining values."""
    pages = extract_pages(pdf)
    expected = {normalize(field).casefold(): field[:100] for field in required_fields}
    values = {label: set() for label in expected}
    for page in pages:
        for line in page.splitlines():
            label, separator, value = line.partition(":")
            key = normalize(label).casefold()
            if separator and key in values and (clean_value := normalize(value)):
                values[key].add(clean_value)
    return {
        "detected": [expected[key] for key, found in values.items() if found],
        "not_detected": [expected[key] for key, found in values.items() if not found],
        "conflicts": [expected[key] for key, found in values.items() if len(found) > 1],
    }
