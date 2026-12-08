from pydantic import BaseModel, ConfigDict
from datetime import date, datetime
from typing import Optional, List, Any


class ComplaintCreate(BaseModel):
    source: Optional[str] = None
    customer: Optional[str] = None
    product: Optional[str] = None
    strength: Optional[str] = None
    batch_number: Optional[str] = None
    manufacturing_date: Optional[date] = None
    expiry_date: Optional[date] = None
    quantity: Optional[int] = None
    quantity_unit: Optional[str] = "units"
    complaint_type: Optional[str] = None
    complaint_date: Optional[date] = None
    description: Optional[str] = None
    severity: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = "Pending Triage"

    ai_completeness_score: Optional[int] = 0
    ai_missing_fields: Optional[List[str]] = None
    ai_risk_level: Optional[str] = None
    ai_risk_justification: Optional[str] = None
    ai_root_causes: Optional[Any] = None
    ai_capa_plan: Optional[Any] = None
    ai_summary: Optional[str] = None
    has_adverse_event: Optional[bool] = False
    is_duplicate: Optional[bool] = False
    duplicate_matched_number: Optional[str] = None


class ComplaintResponse(ComplaintCreate):
    id: int
    complaint_number: Optional[str] = None
    status: str
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class StatusUpdateRequest(BaseModel):
    status: str


class ExtractionRequest(BaseModel):
    text_content: str


class ChatRequest(BaseModel):
    message: str
    complaint_context: Optional[dict] = None
