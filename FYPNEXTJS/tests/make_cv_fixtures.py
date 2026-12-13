"""Produce synthetic document fixtures without using any applicant data."""
from base64 import b64encode
from io import BytesIO
import json

from docx import Document
from PIL import Image, ImageDraw, ImageFont


def encode(content):
    return b64encode(content.getvalue()).decode("ascii")


lines = [
    "Taylor Example",
    "taylor@example.test",
    "Education: BS Computer Science, NUST",
    "Experience: 2 years in software development",
    "Skills: Python, SQL, React",
    "Projects: Resume testing",
]
image = Image.new("RGB", (1080, 580), "white")
font = ImageFont.load_default(size=38)
ImageDraw.Draw(image).multiline_text((44, 42), "\n".join(lines), fill="black", font=font, spacing=12)
png, scanned, docx, text_pdf = (BytesIO() for _ in range(4))
image.save(png, format="PNG")
image.save(scanned, format="PDF")
document = Document()
for line in lines:
    document.add_paragraph(line)
document.save(docx)

# Build a one-page PDF with a text layer using only the standard PDF objects.
content = "BT /F1 17 Tf 55 740 Td " + " 0 -25 Td ".join(f"({line}) Tj" for line in lines) + " ET"
parts = [
    b"<< /Type /Catalog /Pages 2 0 R >>",
    b"<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    f"<< /Length {len(content)} >>\nstream\n{content}\nendstream".encode("ascii"),
]
text_pdf.write(b"%PDF-1.4\n")
offsets = [0]
for num, part in enumerate(parts, start=1):
    offsets.append(text_pdf.tell())
    text_pdf.write(f"{num} 0 obj\n".encode("ascii") + part + b"\nendobj\n")
xref = text_pdf.tell()
text_pdf.write(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode("ascii"))
for offset in offsets[1:]:
    text_pdf.write(f"{offset:010} 00000 n \n".encode("ascii"))
text_pdf.write(f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode("ascii"))
print(json.dumps({
    "qa-photo.png": encode(png),
    "qa-scan.pdf": encode(scanned),
    "qa-text.pdf": encode(text_pdf),
    "qa-document.docx": encode(docx),
}))
