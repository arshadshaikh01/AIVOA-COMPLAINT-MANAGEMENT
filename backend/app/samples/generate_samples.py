import os
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
import docx

SAMPLES_DIR = os.path.dirname(__file__)


def generate_pdf():
    txt_path = os.path.join(SAMPLES_DIR, "sample_1_api_contamination.txt")
    pdf_path = os.path.join(SAMPLES_DIR, "sample_1_api_contamination.pdf")
    with open(txt_path, "r", encoding="utf-8") as f:
        lines = f.read().splitlines()

    c = canvas.Canvas(pdf_path, pagesize=letter)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(50, 750, "BIOMED FORMULATIONS INC. - QUALITY ASSURANCE COMPLAINT REPORT")
    c.setFont("Helvetica", 10)
    y = 720
    for line in lines:
        while len(line) > 88:
            c.drawString(50, y, line[:88])
            line = line[88:]
            y -= 16
        c.drawString(50, y, line)
        y -= 16
        if y < 60:
            c.showPage()
            c.setFont("Helvetica", 10)
            y = 750
    c.save()
    print("Generated:", pdf_path)


def generate_docx():
    docx_path = os.path.join(SAMPLES_DIR, "sample_3_packaging_defect.docx")
    doc = docx.Document()
    doc.add_heading("PHARMACEUTICAL DISTRIBUTOR QUALITY COMPLAINT FORM", level=1)
    lines = [
        "Complaint Source: Website",
        "Customer Name: MedLine Wholesale Pharmacy Distributors",
        "Product Name: Metformin Hydrochloride Extended-Release Tablets",
        "Product Strength/Grade: 500 mg ER (USP)",
        "Batch/Lot Number: MET-2026-331C",
        "Manufacturing Date: 2026-05-18",
        "Expiry Date: 2028-05-17",
        "Quantity Affected: 320 cartons",
        "Complaint Date: 2026-10-08",
        "Complaint Type: Packaging Defect",
        "",
        "DEFECT DETAILS:",
        "During incoming warehouse QA sampling of Batch MET-2026-331C, inspectors found unsealed aluminum lidding foil edges and 2 empty blister cavities across strips in Cartons #12-#28. Additionally, the 2D DataMatrix serialization barcode on 14 outer cartons was smeared and unreadable. No patient exposure occurred; affected cartons were placed in Quarantine Cage B."
    ]
    for line in lines:
        doc.add_paragraph(line)
    doc.save(docx_path)
    print("Generated:", docx_path)


if __name__ == "__main__":
    generate_pdf()
    generate_docx()
