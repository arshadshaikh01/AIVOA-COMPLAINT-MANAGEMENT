import os
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from app.services.parsers import extract_text_from_file

router = APIRouter(prefix="/api/samples", tags=["Sample Documents"])

SAMPLES_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "samples")

SAMPLE_METADATA = [
    {
        "id": "sample_1",
        "title": "API Active Ingredient Contamination (Amoxicillin API)",
        "type": "API Quality Complaint (PDF)",
        "filename": "sample_1_api_contamination.pdf",
    },
    {
        "id": "sample_2",
        "title": "FDF IV Infusion Discoloration (Paracetamol 10mg/mL)",
        "type": "Finished Product Complaint (TXT)",
        "filename": "sample_2_fdf_discoloration.txt",
    },
    {
        "id": "sample_3",
        "title": "FDF Blister Packaging Seal Failure (Metformin 500mg)",
        "type": "Packaging Defect (DOCX)",
        "filename": "sample_3_packaging_defect.docx",
    },
    {
        "id": "sample_4",
        "title": "Clinical Subpotency & Adverse Event (Atorvastatin 20mg)",
        "type": "Safety / PV Escalation (EML Email)",
        "filename": "sample_4_adverse_event.eml",
    },
]


@router.get("/")
def list_samples():
    return SAMPLE_METADATA


@router.get("/{sample_id}")
def get_sample_content(sample_id: str):
    item = next((s for s in SAMPLE_METADATA if s["id"] == sample_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Sample not found")

    filepath = os.path.join(SAMPLES_DIR, item["filename"])
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="Sample file missing on server")

    with open(filepath, "rb") as f:
        raw_bytes = f.read()

    return {
        "sample_id": sample_id,
        "filename": item["filename"],
        "content": extract_text_from_file(item["filename"], raw_bytes),
    }


@router.get("/{sample_id}/download")
def download_sample_file(sample_id: str):
    item = next((s for s in SAMPLE_METADATA if s["id"] == sample_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Sample not found")

    filepath = os.path.join(SAMPLES_DIR, item["filename"])
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="Sample file missing on server")

    return FileResponse(filepath, filename=item["filename"])
