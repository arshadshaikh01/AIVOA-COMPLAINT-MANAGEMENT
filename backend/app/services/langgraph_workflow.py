import json
import logging
from typing import TypedDict, Optional, List, Dict, Any
from langgraph.graph import StateGraph, END

from app.services.parsers import extract_text_from_file
from app.services.groq_client import (
    call_groq_llm,
    heuristic_extract_fields,
    heuristic_risk_rca_capa,
    normalize_date_str,
)
from app.database import SessionLocal
from app.models.complaint import Complaint

logger = logging.getLogger("langgraph_workflow")

VALID_SEVERITIES = {"Low", "Medium", "High", "Critical"}
VALID_PRIORITIES = {"Low", "Medium", "High", "Urgent"}


def _normalize_severity(val: Any, default: str = "Medium") -> str:
    if not val:
        return default
    s = str(val).strip().lower()
    if "crit" in s:
        return "Critical"
    if "high" in s:
        return "High"
    if "low" in s:
        return "Low"
    if "med" in s:
        return "Medium"
    return default


def _normalize_priority(val: Any, default: str = "Medium") -> str:
    if not val:
        return default
    s = str(val).strip().lower()
    if "urg" in s or "crit" in s:
        return "Urgent"
    if "high" in s:
        return "High"
    if "low" in s:
        return "Low"
    if "med" in s:
        return "Medium"
    return default


class ComplaintState(TypedDict):
    file_name: Optional[str]
    file_bytes: Optional[bytes]
    raw_text: Optional[str]

    extracted_fields: Optional[Dict[str, Any]]

    completeness_score: Optional[int]
    missing_fields: Optional[List[str]]
    has_adverse_event: Optional[bool]

    is_duplicate: Optional[bool]
    duplicate_matched_number: Optional[str]

    risk_level: Optional[str]
    risk_justification: Optional[str]
    root_causes: Optional[Dict[str, str]]
    capa_plan: Optional[Dict[str, str]]
    ai_summary: Optional[str]

    final_output: Optional[Dict[str, Any]]


def parse_document_node(state: ComplaintState) -> ComplaintState:
    logger.info("Node 1: parse_document_node")
    raw_text = state.get("raw_text")
    file_bytes = state.get("file_bytes")
    file_name = state.get("file_name")

    if not raw_text and file_bytes and file_name:
        state["raw_text"] = extract_text_from_file(file_name, file_bytes)
    elif not raw_text:
        state["raw_text"] = ""
    return state


def extract_entities_node(state: ComplaintState) -> ComplaintState:
    logger.info("Node 2: extract_entities_node")
    text = state.get("raw_text") or ""

    system_prompt = (
        "You are an expert Pharmaceutical Quality Assurance (QA) QMS AI Assistant. "
        "Extract structured complaint details from unstructured emails, PDFs, DOCX, or reports. "
        "Respond ONLY with a valid JSON object matching this exact schema (use \"\" or null if absent):\n"
        "{\n"
        '  "source": "Email | Phone | Website | In Person | Other",\n'
        '  "customer": "string (Company, Hospital, or Complainant name)",\n'
        '  "product": "string (Drug or API name)",\n'
        '  "strength": "string (Strength or Grade e.g. 500 mg, 10mg/mL, Compact Grade USP)",\n'
        '  "batch_number": "string (Batch/Lot number)",\n'
        '  "manufacturing_date": "YYYY-MM-DD or empty string",\n'
        '  "expiry_date": "YYYY-MM-DD or empty string",\n'
        '  "quantity": integer or null,\n'
        '  "quantity_unit": "string (e.g. kg, vials, cartons, tablets, units)",\n'
        '  "complaint_type": "Packaging Defect | Product Quality | Damaged Product | Contamination | Labeling Issue | Other",\n'
        '  "complaint_date": "YYYY-MM-DD or empty string",\n'
        '  "description": "string (Detailed description of the issue)",\n'
        '  "severity": "Low | Medium | High | Critical",\n'
        '  "priority": "Low | Medium | High | Urgent"\n'
        "}"
    )

    llm_raw = call_groq_llm(
        prompt=text,
        system_prompt=system_prompt,
        json_mode=True,
        task_type="extract",
    )

    fallback = heuristic_extract_fields(text)
    try:
        parsed = json.loads(llm_raw)
        if not isinstance(parsed, dict):
            raise ValueError("Invalid JSON object")
    except Exception:
        parsed = fallback

    # Merge and normalize fields for PostgreSQL + React form inputs
    qty_val = parsed.get("quantity")
    if isinstance(qty_val, str):
        digits = "".join(ch for ch in qty_val if ch.isdigit())
        qty_val = int(digits) if digits else fallback.get("quantity")

    extracted = {
        "source": parsed.get("source") or fallback["source"],
        "customer": parsed.get("customer") or fallback["customer"],
        "product": parsed.get("product") or fallback["product"],
        "strength": parsed.get("strength") or fallback["strength"],
        "batch_number": parsed.get("batch_number") or fallback["batch_number"],
        "manufacturing_date": normalize_date_str(parsed.get("manufacturing_date")) or fallback["manufacturing_date"],
        "expiry_date": normalize_date_str(parsed.get("expiry_date")) or fallback["expiry_date"],
        "quantity": qty_val if isinstance(qty_val, int) else fallback.get("quantity"),
        "quantity_unit": parsed.get("quantity_unit") or fallback.get("quantity_unit", "units"),
        "complaint_type": parsed.get("complaint_type") or fallback["complaint_type"],
        "complaint_date": normalize_date_str(parsed.get("complaint_date")) or fallback["complaint_date"],
        "description": parsed.get("description") or fallback["description"],
        "severity": _normalize_severity(parsed.get("severity"), fallback["severity"]),
        "priority": _normalize_priority(parsed.get("priority"), fallback["priority"]),
    }

    state["extracted_fields"] = extracted
    return state


def check_completeness_node(state: ComplaintState) -> ComplaintState:
    logger.info("Node 3: check_completeness_node")
    fields = state.get("extracted_fields") or {}

    mandatory = [
        ("source", "Complaint Source"),
        ("customer", "Customer Name"),
        ("product", "Product Name"),
        ("batch_number", "Batch / Lot Number"),
        ("manufacturing_date", "Manufacturing Date"),
        ("expiry_date", "Expiry Date"),
        ("quantity", "Quantity Affected"),
        ("complaint_type", "Complaint Type"),
        ("complaint_date", "Complaint Date"),
        ("description", "Detailed Description"),
    ]

    missing = []
    present = 0
    for key, label in mandatory:
        val = fields.get(key)
        if val is not None and str(val).strip() and str(val).strip().lower() not in {"null", "none", "n/a", "unknown"}:
            present += 1
        else:
            missing.append(label)

    state["completeness_score"] = int((present / len(mandatory)) * 100)
    state["missing_fields"] = missing

    desc = str(fields.get("description") or "").lower()
    negated = "zero adverse event" in desc or "no adverse event" in desc or "no patient received" in desc or "no patient exposure" in desc
    ae_keywords = ["hospital", "death", "reaction", "anaphylaxis", "toxicity", "illness", "injury", "adverse event", "chest discomfort"]
    state["has_adverse_event"] = (not negated) and any(k in desc for k in ae_keywords)

    return state


def check_duplicates_node(state: ComplaintState) -> ComplaintState:
    logger.info("Node 4: check_duplicates_node")
    fields = state.get("extracted_fields") or {}
    batch_num = fields.get("batch_number")

    state["is_duplicate"] = False
    state["duplicate_matched_number"] = None

    if batch_num and len(str(batch_num).strip()) > 2:
        db = SessionLocal()
        try:
            match = (
                db.query(Complaint)
                .filter(Complaint.batch_number == str(batch_num).strip())
                .order_by(Complaint.created_at.desc())
                .first()
            )
            if match:
                state["is_duplicate"] = True
                state["duplicate_matched_number"] = match.complaint_number
        except Exception as e:
            logger.error(f"Duplicate check DB error: {e}")
        finally:
            db.close()

    return state


def analyze_risk_rca_capa_node(state: ComplaintState) -> ComplaintState:
    logger.info("Node 5: analyze_risk_rca_capa_node")
    fields = state.get("extracted_fields") or {}
    has_ae = state.get("has_adverse_event", False)

    system_prompt = (
        "You are an expert Pharmaceutical Quality Risk Management (ICH Q9) & CAPA (ICH Q10) Specialist. "
        "Respond ONLY in valid JSON:\n"
        "{\n"
        '  "risk_level": "Critical | High | Medium | Low",\n'
        '  "risk_justification": "ICH Q9 rationale string",\n'
        '  "root_causes": {"man": "...", "machine": "...", "material": "...", "method": "...", "measurement": "...", "milieu": "..."},\n'
        '  "capa_plan": {"containment": "...", "corrective_actions": "...", "preventive_actions": "..."},\n'
        '  "ai_summary": "Concise executive summary"\n'
        "}"
    )

    prompt = (
        f"Analyze Quality Risk, 6M Ishikawa Root Causes, and 3-tier CAPA for this complaint "
        f"(Adverse Event flagged: {has_ae}):\n{json.dumps(fields, indent=2)}"
    )

    llm_raw = call_groq_llm(
        prompt=prompt,
        system_prompt=system_prompt,
        json_mode=True,
        task_type="risk_rca_capa",
        context={"fields": fields},
    )

    fallback = heuristic_risk_rca_capa(fields)
    try:
        res = json.loads(llm_raw)
        state["risk_level"] = _normalize_severity(res.get("risk_level"), fallback["risk_level"])
        state["risk_justification"] = res.get("risk_justification") or fallback["risk_justification"]
        state["root_causes"] = res.get("root_causes") or fallback["root_causes"]
        state["capa_plan"] = res.get("capa_plan") or fallback["capa_plan"]
        state["ai_summary"] = res.get("ai_summary") or fallback["ai_summary"]
    except Exception:
        state["risk_level"] = fallback["risk_level"]
        state["risk_justification"] = fallback["risk_justification"]
        state["root_causes"] = fallback["root_causes"]
        state["capa_plan"] = fallback["capa_plan"]
        state["ai_summary"] = fallback["ai_summary"]

    return state


def synthesize_output_node(state: ComplaintState) -> ComplaintState:
    logger.info("Node 6: synthesize_output_node")
    state["final_output"] = {
        "fields": state.get("extracted_fields") or {},
        "completeness_score": state.get("completeness_score", 0),
        "missing_fields": state.get("missing_fields") or [],
        "has_adverse_event": state.get("has_adverse_event", False),
        "is_duplicate": state.get("is_duplicate", False),
        "duplicate_matched_number": state.get("duplicate_matched_number"),
        "risk_level": state.get("risk_level", "Medium"),
        "risk_justification": state.get("risk_justification", ""),
        "root_causes": state.get("root_causes") or {},
        "capa_plan": state.get("capa_plan") or {},
        "ai_summary": state.get("ai_summary", ""),
    }
    return state


def build_complaint_workflow():
    graph = StateGraph(ComplaintState)
    graph.add_node("parse_document", parse_document_node)
    graph.add_node("extract_entities", extract_entities_node)
    graph.add_node("check_completeness", check_completeness_node)
    graph.add_node("check_duplicates", check_duplicates_node)
    graph.add_node("analyze_risk_rca_capa", analyze_risk_rca_capa_node)
    graph.add_node("synthesize_output", synthesize_output_node)

    graph.set_entry_point("parse_document")
    graph.add_edge("parse_document", "extract_entities")
    graph.add_edge("extract_entities", "check_completeness")
    graph.add_edge("check_completeness", "check_duplicates")
    graph.add_edge("check_duplicates", "analyze_risk_rca_capa")
    graph.add_edge("analyze_risk_rca_capa", "synthesize_output")
    graph.add_edge("synthesize_output", END)

    return graph.compile()


complaint_workflow_app = build_complaint_workflow()


def run_complaint_pipeline(
    file_name: Optional[str] = None,
    file_bytes: Optional[bytes] = None,
    raw_text: Optional[str] = None,
) -> Dict[str, Any]:
    initial_state: ComplaintState = {
        "file_name": file_name,
        "file_bytes": file_bytes,
        "raw_text": raw_text,
        "extracted_fields": None,
        "completeness_score": 0,
        "missing_fields": [],
        "has_adverse_event": False,
        "is_duplicate": False,
        "duplicate_matched_number": None,
        "risk_level": None,
        "risk_justification": None,
        "root_causes": None,
        "capa_plan": None,
        "ai_summary": None,
        "final_output": None,
    }
    result = complaint_workflow_app.invoke(initial_state)
    return result.get("final_output") or {}
