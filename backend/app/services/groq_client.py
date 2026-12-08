import os
import re
import json
import logging
from datetime import datetime
from typing import Optional, Dict, Any
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

logger = logging.getLogger("groq_client")

DEFAULT_MODEL = os.getenv("GROQ_PRIMARY_MODEL", "gemma2-9b-it")
FALLBACK_MODEL = os.getenv("GROQ_FALLBACK_MODEL", "llama-3.3-70b-versatile")

_runtime_api_key: Optional[str] = None


def set_runtime_api_key(api_key: str) -> None:
    global _runtime_api_key
    _runtime_api_key = api_key.strip() if api_key else None


def get_effective_api_key() -> str:
    if _runtime_api_key:
        return _runtime_api_key
    key = os.getenv("GROQ_API_KEY", "")
    if key and key.strip() and key.strip() != "your_groq_api_key_here":
        return key.strip()
    return ""


def get_llm_status() -> Dict[str, Any]:
    key = get_effective_api_key()
    return {
        "connected": bool(key),
        "mode": "groq" if key else "heuristic_fallback",
        "primary_model": DEFAULT_MODEL,
        "fallback_model": FALLBACK_MODEL,
    }


def get_groq_client() -> Optional[Groq]:
    api_key = get_effective_api_key()
    if not api_key:
        return None
    return Groq(api_key=api_key)


def clean_json_response(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def normalize_date_str(val: Optional[str]) -> str:
    """Convert common date strings into YYYY-MM-DD for HTML date inputs and PostgreSQL Date columns."""
    if not val:
        return ""
    s = str(val).strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
        return s

    # Strip weekday / timezone suffixes from email Date headers if needed
    s_clean = re.sub(r"^[A-Za-z]{3},\s*", "", s)
    s_clean = re.sub(r"\s+\d{2}:\d{2}(:\d{2})?.*$", "", s_clean).strip()

    formats = [
        "%Y-%m-%d",
        "%d %B %Y",
        "%d %b %Y",
        "%B %d, %Y",
        "%b %d, %Y",
        "%d/%m/%Y",
        "%m/%d/%Y",
        "%d-%m-%Y",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(s_clean, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return ""


def call_groq_llm(
    prompt: str,
    system_prompt: str = "",
    model: Optional[str] = None,
    json_mode: bool = False,
    task_type: str = "general",
    context: Optional[Dict[str, Any]] = None,
) -> str:
    client = get_groq_client()
    model_name = model or DEFAULT_MODEL

    if not client:
        logger.info("Groq API key not configured; running heuristic fallback for task=%s.", task_type)
        return heuristic_fallback_response(prompt, json_mode=json_mode, task_type=task_type, context=context)

    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    kwargs: Dict[str, Any] = {
        "messages": messages,
        "model": model_name,
        "temperature": 0.1,
    }
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}

    try:
        chat_completion = client.chat.completions.create(**kwargs)
        content = chat_completion.choices[0].message.content or ""
        return clean_json_response(content) if json_mode else content
    except Exception as e:
        logger.warning(f"Primary Groq model {model_name} failed ({e}); trying fallback {FALLBACK_MODEL}.")
        if model_name != FALLBACK_MODEL:
            try:
                kwargs["model"] = FALLBACK_MODEL
                chat_completion = client.chat.completions.create(**kwargs)
                content = chat_completion.choices[0].message.content or ""
                return clean_json_response(content) if json_mode else content
            except Exception as e2:
                logger.error(f"Fallback Groq model failed: {e2}")

        return heuristic_fallback_response(prompt, json_mode=json_mode, task_type=task_type, context=context)


def _match_field(text: str, patterns: list[str]) -> str:
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE | re.MULTILINE)
        if m:
            val = m.group(1).strip()
            if val:
                return val
    return ""


def heuristic_extract_fields(raw_text: str) -> Dict[str, Any]:
    text = raw_text.strip()
    lower = text.lower()

    source = _match_field(text, [r"(?:Complaint Source|Source|Channel)\s*[:\-]\s*(.+)"])
    if not source:
        if "subject:" in lower and "from:" in lower:
            source = "Email"
        elif "hospital" in lower or "pharmacy" in lower:
            source = "Hospital / Pharmacy"
        elif "portal" in lower or "website" in lower:
            source = "Website"
        else:
            source = "Email"

    # Map source cleanly to standard options when recognizable
    src_l = source.lower()
    if "email" in src_l:
        source_normalized = "Email"
    elif "phone" in src_l:
        source_normalized = "Phone"
    elif "portal" in src_l or "web" in src_l:
        source_normalized = "Website"
    elif "person" in src_l or "field" in src_l:
        source_normalized = "In Person"
    else:
        source_normalized = source[:100]

    customer = _match_field(text, [
        r"(?:Customer Name|Customer|Institution|Account)\s*[:\-]\s*(.+)",
        r"(?:From)\s*[:\-]\s*([^<\n\r]+)",
    ]) or "External Pharma Customer"

    product = _match_field(text, [
        r"(?:Target API Product|Product Name|Product|Drug Name|Material)\s*[:\-]\s*(.+)",
    ])
    if not product:
        if "amoxicillin" in lower:
            product = "Amoxicillin Trihydrate API"
        elif "paracetamol" in lower or "acetaminophen" in lower:
            product = "Paracetamol Infusion 10mg/mL"
        elif "metformin" in lower:
            product = "Metformin Hydrochloride Tablets"
        elif "atorvastatin" in lower:
            product = "Atorvastatin Calcium Tablets"
        else:
            product = "Pharmaceutical Product"

    strength = _match_field(text, [
        r"(?:Product Strength(?:/Grade)?|Strength(?:/Grade)?|Dosage Form|Grade)\s*[:\-]\s*(.+)",
    ])
    if not strength and " - " in product:
        parts = product.split(" - ", 1)
        product = parts[0].strip()
        strength = parts[1].strip()
    if not strength:
        sm = re.search(r"(\d+\s*(?:mg/mL|mg|mcg|g|%)(?:\s*/\s*\d+\s*mL)?)", text, re.IGNORECASE)
        if sm:
            strength = sm.group(1)

    batch_number = _match_field(text, [
        r"(?:Batch\s*(?:/\s*Lot)?\s*Number|Lot\s*Number|Batch\s*#|Lot\s*#)\s*[:\-]\s*([A-Z0-9\-_/]+)",
        r"\b([A-Z]{2,5}-\d{4}-[A-Z0-9]{2,6})\b",
    ])

    mfg_raw = _match_field(text, [r"(?:Manufacturing Date|Mfg\.?\s*Date)\s*[:\-]\s*(.+)"])
    exp_raw = _match_field(text, [r"(?:Expiry Date|Expiration Date|Exp\.?\s*Date)\s*[:\-]\s*(.+)"])
    cmp_raw = _match_field(text, [r"(?:Complaint Date|Date Received|Date)\s*[:\-]\s*(.+)"])

    qty_raw = _match_field(text, [r"(?:Quantity Affected|Affected Quantity|Qty Affected)\s*[:\-]\s*(.+)"])
    quantity_num = None
    quantity_unit = "units"
    if qty_raw:
        qm = re.search(r"(\d+)\s*([A-Za-z]+)?", qty_raw)
        if qm:
            quantity_num = int(qm.group(1))
            if qm.group(2):
                quantity_unit = qm.group(2)

    ctype = _match_field(text, [r"(?:Complaint Type|Defect Category|Defect Type|Problem Code)\s*[:\-]\s*(.+)"])
    if not ctype:
        if any(k in lower for k in ["metallic", "contamination", "foreign", "speck", "particulate", "mold"]):
            ctype = "Contamination"
        elif any(k in lower for k in ["blister", "seal", "empty pocket", "packaging", "carton"]):
            ctype = "Packaging Defect"
        elif any(k in lower for k in ["label", "barcode", "serialization", "leaflet"]):
            ctype = "Labeling Issue"
        elif any(k in lower for k in ["discolor", "yellow", "precipitat", "subpotency", "assay", "oos"]):
            ctype = "Product Quality"
        elif any(k in lower for k in ["broken", "cracked", "damaged", "chipped"]):
            ctype = "Damaged Product"
        else:
            ctype = "Other"

    desc_match = re.search(
        r"(?:COMPLAINT DESCRIPTION|DEFECT DETAILS|INCIDENT DESCRIPTION|DETAILS|Body)\s*[:\-]\s*(.+)",
        text,
        re.IGNORECASE | re.DOTALL,
    )
    description = desc_match.group(1).strip() if desc_match else text
    if len(description) > 1500:
        description = description[:1500].rstrip() + "..."

    if re.search(r"\b(death|anaphylaxis|hospitalization|hospitalized|icu|sterility|life-threatening|class i)\b", lower):
        severity = "Critical"
        priority = "Urgent"
    elif re.search(r"\b(contamination|metallic|particulate|precipitate|precipitation|urgent|subpotency|wrong label)\b", lower):
        severity = "High"
        priority = "High"
    elif re.search(r"\b(scuff|cosmetic|minor|off-center)\b", lower):
        severity = "Low"
        priority = "Low"
    else:
        severity = "Medium"
        priority = "Medium"

    return {
        "source": source_normalized,
        "customer": customer[:150],
        "product": product[:150],
        "strength": (strength or "Standard Pharmacopeial Grade")[:100],
        "batch_number": batch_number[:100],
        "manufacturing_date": normalize_date_str(mfg_raw),
        "expiry_date": normalize_date_str(exp_raw),
        "quantity": quantity_num,
        "quantity_unit": quantity_unit,
        "complaint_type": ctype[:100],
        "complaint_date": normalize_date_str(cmp_raw) or datetime.now().strftime("%Y-%m-%d"),
        "description": description,
        "severity": severity,
        "priority": priority,
    }


def heuristic_risk_rca_capa(fields: Dict[str, Any]) -> Dict[str, Any]:
    product = fields.get("product") or "Pharmaceutical Product"
    batch = fields.get("batch_number") or "Unknown Batch"
    defect_type = (fields.get("complaint_type") or "").lower()
    desc = (fields.get("description") or "").lower()
    severity = fields.get("severity") or "Medium"

    negated_ae = "zero adverse event" in desc or "no adverse event" in desc or "no patient received" in desc or "no patient exposure" in desc
    has_ae = (not negated_ae) and bool(re.search(
        r"\b(hospital|hospitalization|death|reaction|anaphylaxis|toxicity|illness|injury|adverse event|chest discomfort|icu)\b",
        desc,
    ))

    if has_ae or severity == "Critical":
        risk_level = "Critical"
        risk_justification = (
            f"ICH Q9 Critical Risk: Patient safety / Pharmacovigilance signal detected for {product} (Batch {batch}). "
            "Requires immediate batch quarantine, 24-hour PV escalation, and FDA Field Alert / Regulatory evaluation."
        )
    elif "contamin" in defect_type or "particulate" in desc or "metallic" in desc or "precipitat" in desc or severity == "High":
        risk_level = "High"
        risk_justification = (
            f"ICH Q9 High Risk: {fields.get('complaint_type', 'Quality defect')} reported in {product} (Batch {batch}) "
            "presents elevated risk to product purity, integrity, and batch release compliance."
        )
    elif severity == "Low":
        risk_level = "Low"
        risk_justification = (
            f"ICH Q9 Low Risk: Isolated aesthetic or minor packaging issue in {product} (Batch {batch}) with no "
            "expected impact on Critical Quality Attributes (CQAs) or patient safety."
        )
    else:
        risk_level = "Medium"
        risk_justification = (
            f"ICH Q9 Medium Risk: Defect in {product} (Batch {batch}) warrants retain sample verification, "
            "Batch Production Record review, and targeted CAPA within 30 days."
        )

    if "contamin" in defect_type or "metallic" in desc:
        root_causes = {
            "man": "In-process sieving inspection and line clearance verification gap prior to drumming.",
            "machine": "Mechanical wear on stainless steel mill sifter mesh or bearing seal.",
            "material": "Primary drum polyethylene liner integrity compromised during filling.",
            "method": "Post-milling metal detector sensitivity threshold verification interval insufficient.",
            "measurement": "Composite sampling frequency failed to capture localized particulate pockets.",
            "milieu": "Cleanroom pressure differential or localized humidity excursion during transfer.",
        }
        capa_plan = {
            "containment": f"Place Batch {batch} and sister lots on immediate QA Quarantine Hold; perform microscopy and magnetic trap check on retains.",
            "corrective_actions": "Disassemble and inspect milling screens, recalibrate inline metal detector, and execute 100% re-screening if validated.",
            "preventive_actions": "Mandate pre/post-batch sifter screen integrity sign-off and shorten Preventive Maintenance intervals in QMS SOP.",
        }
    elif "discolor" in desc or "precipitat" in desc or "infusion" in product.lower():
        root_causes = {
            "man": "Incomplete nitrogen sparging verification during sterile compounding hold.",
            "machine": "Autoclave sterilization thermal overshoot or crimping head torque drift.",
            "material": "Elastomeric rubber stopper extractables or trace dissolved oxygen ingress.",
            "method": "Extended pre-filtration hold duration exposed solution to oxidative degradation.",
            "measurement": "Inline dissolved oxygen probe calibration drift during release testing.",
            "milieu": "Photolytic or thermal excursion during distribution / storage.",
        }
        capa_plan = {
            "containment": f"Quarantine warehouse inventory of Batch {batch}; initiate Container Closure Integrity Testing (CCIT) and HPLC assay on retains.",
            "corrective_actions": "Audit sterilization thermal profiles and nitrogen headspace residual oxygen levels; replace worn crimping rollers.",
            "preventive_actions": "Enforce SCADA interlocks on headspace oxygen limits and tighten stability monitoring pull points.",
        }
    elif "packaging" in defect_type or "blister" in desc or "seal" in desc or "barcode" in desc:
        root_causes = {
            "man": "Line clearance and vision camera challenge test omitted after foil reel splice.",
            "machine": "Blister sealing platen uneven pressure / worn knurling die or printer head fouling.",
            "material": "Lidding foil heat-seal lacquer thickness variation from supplier lot.",
            "method": "Packaging line speed exceeded validated thermal dwell window during ramp-up.",
            "measurement": "In-process vacuum methylene blue dye leak test sample size insufficient at splice zones.",
            "milieu": "Packaging suite ambient humidity spike affecting blister film rigidity.",
        }
        capa_plan = {
            "containment": f"Segregate remaining cartons of Batch {batch}; issue distributor hold and retrieve complaint samples for vacuum leak testing.",
            "corrective_actions": "Re-verify sealing die temperature/pressure profile, clean 2D DataMatrix printhead, and re-train line operators.",
            "preventive_actions": "Enforce 100% automated vision reject verification post-reel splice and update Supplier Quality Agreement.",
        }
    else:
        root_causes = {
            "man": "Operator adherence to in-process sampling and batch record verification SOP.",
            "machine": "Process equipment or analytical instrument calibration drift.",
            "material": "Raw material or primary packaging component lot-to-lot variability.",
            "method": "Manufacturing or granulation/drying cycle parameter tolerance window too wide.",
            "measurement": "QC analytical test sensitivity or stability pull interval limitation.",
            "milieu": "Environmental temperature or relative humidity excursion during storage/transit.",
        }
        capa_plan = {
            "containment": f"Place Batch {batch} ({product}) on QA Quarantine Hold and pull retain samples for full QC testing.",
            "corrective_actions": "Review Batch Production Record (BPR), run HPLC potency/impurity re-test on retains, and verify equipment calibration.",
            "preventive_actions": "Tighten in-process IPC limits in master batch record and track effectiveness over next 5 batches.",
        }

    ai_summary = (
        f"[{risk_level} Risk] Complaint logged for {product} (Batch {batch}) from {fields.get('customer', 'Customer')}. "
        f"Classified as {fields.get('complaint_type', 'Product Quality')} with immediate QA containment and 6M Ishikawa CAPA plan."
    )

    return {
        "risk_level": risk_level,
        "risk_justification": risk_justification,
        "root_causes": root_causes,
        "capa_plan": capa_plan,
        "ai_summary": ai_summary,
    }


def heuristic_chat_reply(prompt: str, context: Optional[Dict[str, Any]] = None) -> str:
    ctx = context or {}
    form = ctx.get("form") or {}
    ai = ctx.get("aiAssessment") or ctx.get("aiResults") or {}
    q = prompt.lower()

    product = form.get("productName") or form.get("product") or "the reported product"
    batch = form.get("batchNumber") or form.get("batch_number") or "N/A"
    risk = ai.get("risk_level") or ai.get("riskLevel") or form.get("severity") or "Pending"
    completeness = ai.get("completeness_score") if ai.get("completeness_score") is not None else ai.get("completenessScore", 0)
    missing = ai.get("missing_fields") or ai.get("missingFields") or []
    capa = ai.get("capa_plan") or ai.get("capaPlan") or {}
    rca = ai.get("root_causes") or ai.get("rootCauses") or {}

    if not form.get("productName") and not form.get("description"):
        return (
            "No complaint is currently loaded. Upload a PDF, DOCX, EML, or TXT file, paste complaint text, "
            "or click 'Load Sample' so I can assist with Risk, RCA, CAPA, and GxP questions."
        )

    if any(k in q for k in ["risk", "severity", "ich", "critical", "priority"]):
        return (
            f"For {product} (Batch {batch}), the AI Risk Classification is {risk}. "
            f"{ai.get('risk_justification') or ai.get('riskJustification') or ''} "
            "Under ICH Q9, ensure retain sample inspection and batch genealogy review are prioritized."
        )
    if any(k in q for k in ["capa", "contain", "corrective", "preventive", "action", "next step"]):
        return (
            f"Recommended 3-Tier CAPA for {product} (Batch {batch}):\n"
            f"1) Containment: {capa.get('containment', 'Quarantine affected batch and inspect retains.')}\n"
            f"2) Corrective: {capa.get('corrective_actions', 'Review BPR and recalibrate equipment.')}\n"
            f"3) Preventive: {capa.get('preventive_actions', 'Update site SOP and inline monitoring.')}"
        )
    if any(k in q for k in ["root", "cause", "why", "rca", "ishikawa"]):
        top = "; ".join([f"{k.upper()}: {v}" for k, v in list(rca.items())[:3]])
        return f"Top 6M Ishikawa Root Causes for {product} (Batch {batch}): {top or 'Run extraction first.'}"
    if any(k in q for k in ["missing", "complete", "gxp", "field"]):
        if missing:
            return f"GxP Completeness Score is {completeness}%. Missing mandatory fields: {', '.join(missing)}."
        return f"GxP Completeness Score is {completeness}%. All mandatory intake fields are populated."
    if any(k in q for k in ["summar", "overview", "brief"]):
        return ai.get("ai_summary") or ai.get("aiSummary") or f"Complaint for {product} (Batch {batch}), classified as {risk} risk."

    return (
        f"Current intake context — {product} (Batch {batch} | {risk} Risk | {completeness}% GxP Completeness): "
        f"{ai.get('ai_summary') or ai.get('aiSummary') or 'Ask me about ICH Q9 Risk, 6M Root Causes, CAPA Containment, or Missing GxP Fields.'}"
    )


def heuristic_fallback_response(
    prompt: str,
    json_mode: bool = False,
    task_type: str = "general",
    context: Optional[Dict[str, Any]] = None,
) -> str:
    if task_type == "extract":
        return json.dumps(heuristic_extract_fields(prompt))
    elif task_type == "risk_rca_capa":
        fields = (context or {}).get("fields") or {}
        return json.dumps(heuristic_risk_rca_capa(fields))
    elif task_type == "chat":
        return heuristic_chat_reply(prompt, context=context)
    return json.dumps({"result": "Analysis complete."}) if json_mode else "Analysis complete."
