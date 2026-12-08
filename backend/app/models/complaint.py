from sqlalchemy import Column, Integer, String, Text, Date, DateTime, Boolean, JSON
from sqlalchemy.sql import func
from app.database import Base


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, index=True)

    complaint_number = Column(String(50), unique=True, index=True)

    source = Column(String(100))
    customer = Column(String(150))

    product = Column(String(150))
    strength = Column(String(100))
    batch_number = Column(String(100), index=True)

    manufacturing_date = Column(Date)
    expiry_date = Column(Date)

    quantity = Column(Integer)
    quantity_unit = Column(String(50), default="units")

    complaint_type = Column(String(100))
    complaint_date = Column(Date)

    description = Column(Text)

    severity = Column(String(50))
    priority = Column(String(50))

    status = Column(String(50), default="Pending Triage")

    # AI Copilot & QMS Risk Assessment fields
    ai_completeness_score = Column(Integer, default=0)
    ai_missing_fields = Column(JSON, nullable=True)
    ai_risk_level = Column(String(50), nullable=True)
    ai_risk_justification = Column(Text, nullable=True)
    ai_root_causes = Column(JSON, nullable=True)
    ai_capa_plan = Column(JSON, nullable=True)
    ai_summary = Column(Text, nullable=True)
    has_adverse_event = Column(Boolean, default=False)
    is_duplicate = Column(Boolean, default=False)
    duplicate_matched_number = Column(String(50), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
