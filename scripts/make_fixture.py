"""Create the synthetic source PDF from the versioned ground truth."""

import json
import textwrap
from pathlib import Path

directory = Path(__file__).resolve().parents[1] / "contracts" / "fixtures"
fixture = json.loads((directory / "procedure.json").read_text(encoding="utf-8"))
paragraphs = ["Beca Horizonte - Ejemplo ficticio", fixture["institution"]]
paragraphs += [
    item["sources"][0]["excerpt"] for item in fixture["requirements"] + fixture["dates"]
]
lines = [
    line for paragraph in paragraphs for line in textwrap.wrap(paragraph, 80) + [""]
]
commands = [b"BT /F1 12 Tf 50 770 Td 20 TL"]
for line in lines:
    escaped = line.replace("(", r"\(").replace(")", r"\)")
    commands.append(f"({escaped}) Tj T*".encode("cp1252"))
stream = b"\n".join(commands + [b"ET"])
objects = [
    b"<< /Type /Catalog /Pages 2 0 R >>",
    b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R "
    + b"/Resources << /Font << /F1 5 0 R >> >> >>",
    f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream",
    b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
]
pdf = bytearray(b"%PDF-1.4\n")
offsets = []
for number, entry in enumerate(objects, 1):
    offsets.append(len(pdf))
    pdf.extend(f"{number} 0 obj\n".encode() + entry + b"\nendobj\n")
xref = len(pdf)
pdf.extend(b"xref\n0 6\n0000000000 65535 f \n")
for offset in offsets:
    pdf.extend(f"{offset:010d} 00000 n \n".encode())
pdf.extend(f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
(directory / "bases-horizonte.pdf").write_bytes(pdf)
