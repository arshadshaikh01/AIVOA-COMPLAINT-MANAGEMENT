import io
import email
from email import policy
import pypdf
import docx


def parse_pdf(file_bytes: bytes) -> str:
    try:
        reader = pypdf.PdfReader(io.BytesIO(file_bytes))
        pages = []
        for page in reader.pages:
            extracted = page.extract_text()
            if extracted:
                pages.append(extracted)
        return "\n".join(pages).strip()
    except Exception as e:
        return f"Error parsing PDF: {str(e)}"


def parse_docx(file_bytes: bytes) -> str:
    try:
        doc = docx.Document(io.BytesIO(file_bytes))
        lines = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if cells:
                    lines.append(" | ".join(cells))
        return "\n".join(lines).strip()
    except Exception as e:
        return f"Error parsing DOCX: {str(e)}"


def parse_eml(file_bytes: bytes) -> str:
    try:
        msg = email.message_from_bytes(file_bytes, policy=policy.default)
        subject = msg.get("subject", "")
        sender = msg.get("from", "")
        date_val = msg.get("date", "")

        body = ""
        if msg.is_multipart():
            for part in msg.walk():
                content_type = part.get_content_type()
                content_disposition = str(part.get("Content-Disposition"))
                if content_type == "text/plain" and "attachment" not in content_disposition:
                    payload = part.get_payload(decode=True)
                    if payload:
                        body += payload.decode("utf-8", errors="ignore") + "\n"
        else:
            payload = msg.get_payload(decode=True)
            if payload:
                body = payload.decode("utf-8", errors="ignore")

        return f"Subject: {subject}\nFrom: {sender}\nDate: {date_val}\n\nBody:\n{body}".strip()
    except Exception as e:
        return f"Error parsing EML: {str(e)}"


def extract_text_from_file(file_name: str, file_bytes: bytes) -> str:
    ext = file_name.split(".")[-1].lower() if "." in file_name else ""
    if ext == "pdf":
        return parse_pdf(file_bytes)
    elif ext in ["docx", "doc"]:
        return parse_docx(file_bytes)
    elif ext in ["eml", "msg"]:
        return parse_eml(file_bytes)
    else:
        return file_bytes.decode("utf-8", errors="ignore").strip()
