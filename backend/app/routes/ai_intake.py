from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from pydantic import BaseModel
from typing import Optional
import json

from app.services.langgraph_workflow import run_complaint_pipeline
from app.services.groq_client import call_groq_llm, get_llm_status, set_runtime_api_key
from app.schemas import ExtractionRequest, ChatRequest

router = APIRouter(prefix="/api/ai", tags=["AI Intake & Copilot"])


class ApiKeyRequest(BaseModel):
    api_key: str


@router.get("/llm-status")
def llm_status():
    return get_llm_status()


@router.post("/set-api-key")
def configure_api_key(req: ApiKeyRequest):
    set_runtime_api_key(req.api_key)
    return {"status": "success", "llm": get_llm_status()}


@router.post("/process-document")
async def process_document(
    file: Optional[UploadFile] = File(None),
    text_content: Optional[str] = Form(None),
):
    file_name = file.filename if file else None
    file_bytes = await file.read() if file else None

    if not file_bytes and not text_content:
        raise HTTPException(status_code=400, detail="Either file upload or text_content must be provided.")
    if file_bytes and len(file_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 10MB max limit.")

    result = run_complaint_pipeline(file_name=file_name, file_bytes=file_bytes, raw_text=text_content)
    return {
        "status": "success",
        "llm_mode": get_llm_status()["mode"],
        "data": result,
    }


@router.post("/process-text")
async def process_text(request: ExtractionRequest):
    if not request.text_content.strip():
        raise HTTPException(status_code=400, detail="text_content is required.")

    result = run_complaint_pipeline(raw_text=request.text_content)
    return {
        "status": "success",
        "llm_mode": get_llm_status()["mode"],
        "data": result,
    }


@router.post("/chat")
async def chat_with_copilot(request: ChatRequest):
    ctx = request.complaint_context or {}

    system_prompt = (
        "You are the AI Complaint Intake & Quality Assurance Assistant for a Pharmaceutical QMS. "
        "Answer questions concisely and accurately based on 21 CFR 211, ICH Q7, ICH Q9, and ICH Q10 guidelines "
        "and the current complaint context below:\n"
        f"{json.dumps(ctx, indent=2)}"
    )

    reply = call_groq_llm(
        prompt=request.message,
        system_prompt=system_prompt,
        task_type="chat",
        context=ctx,
    )

    return {"status": "success", "reply": reply}
