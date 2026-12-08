import { useSelector } from "react-redux";
import {
  Flame,
  FileCheck2,
  CopyCheck,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Wrench,
  ShieldAlert,
} from "lucide-react";

function RiskAssessmentPanel({ compact = false, onViewFull }) {
  const ai = useSelector((state) => state.complaint.aiAssessment);

  if (!ai.risk_level) {
    if (compact) return null;
    return (
      <div className="risk-empty-state">
        <ShieldAlert size={34} />
        <h3>No AI Risk Assessment Yet</h3>
        <p>
          Upload a complaint document (PDF, DOCX, EML, TXT), paste complaint
          text, or load a sample in the Intake Assistant to generate ICH Q9 Risk
          Classification, Completeness Score, Duplicate Check, 6M Root Cause
          Analysis, and a 3-Tier CAPA Plan.
        </p>
      </div>
    );
  }

  const riskClass = (ai.risk_level || "medium").toLowerCase();

  return (
    <div className="risk-copilot-wrapper">
      {/* Top 3 KPI cards: Risk Classification, Completeness Checker, Duplicate Detection */}
      <div className="risk-kpi-grid">
        <div className="risk-kpi-card">
          <div className="risk-kpi-top">
            <span>AI RISK CLASSIFICATION (ICH Q9)</span>
            <Flame size={17} className="icon-amber" />
          </div>
          <div className="risk-badge-row">
            <span className={`risk-pill ${riskClass}`}>
              {ai.risk_level} Risk
            </span>
            {ai.has_adverse_event && (
              <span className="pv-alert-pill">PV Safety Alert</span>
            )}
          </div>
          <p className="risk-desc">{ai.risk_justification}</p>
        </div>

        <div className="risk-kpi-card">
          <div className="risk-kpi-top">
            <span>COMPLETENESS CHECKER</span>
            <FileCheck2 size={17} className="icon-blue" />
          </div>
          <div className="completeness-score">
            <strong>{ai.completeness_score}%</strong>
            <span>GxP Intake Score</span>
          </div>
          {ai.missing_fields && ai.missing_fields.length > 0 ? (
            <div className="missing-fields-box">
              <strong>Missing: </strong>
              {ai.missing_fields.join(", ")}
            </div>
          ) : (
            <div className="complete-ok">
              <CheckCircle2 size={15} />
              <span>All mandatory GxP fields populated.</span>
            </div>
          )}
        </div>

        <div className="risk-kpi-card">
          <div className="risk-kpi-top">
            <span>DUPLICATE DETECTION</span>
            <CopyCheck size={17} className="icon-indigo" />
          </div>
          {ai.is_duplicate ? (
            <div className="duplicate-alert-box">
              <div className="dup-title">
                <AlertTriangle size={15} />
                <span>Potential Duplicate Detected</span>
              </div>
              <p>
                Matches existing batch record:{" "}
                <strong>{ai.duplicate_matched_number}</strong>
              </p>
            </div>
          ) : (
            <div className="unique-batch-box">
              <div className="complete-ok">
                <CheckCircle2 size={15} />
                <span>Unique Batch Complaint</span>
              </div>
              <p>No duplicate batch complaint found in PostgreSQL QMS.</p>
            </div>
          )}
        </div>
      </div>

      {compact ? (
        <div className="risk-compact-footer">
          <div className="summary-strip">
            <ShieldAlert size={16} />
            <span>{ai.ai_summary}</span>
          </div>
          {onViewFull && (
            <button
              type="button"
              className="view-full-copilot-btn"
              onClick={onViewFull}
            >
              Open Full 6M Root Cause &amp; CAPA Plan →
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="rca-capa-grid">
            {/* 6M Ishikawa Root Cause Recommendation */}
            <div className="rca-card">
              <div className="rca-card-header">
                <Layers size={18} className="icon-purple" />
                <h3>Root Cause Recommendation (Ishikawa 6M)</h3>
              </div>
              <div className="rca-list">
                {ai.root_causes &&
                  Object.entries(ai.root_causes).map(([key, val]) => (
                    <div className="rca-item" key={key}>
                      <span className="rca-tag">{key.toUpperCase()}</span>
                      <p>{val}</p>
                    </div>
                  ))}
              </div>
            </div>

            {/* 3-Tier CAPA Recommendation */}
            <div className="capa-card">
              <div className="rca-card-header">
                <Wrench size={18} className="icon-blue" />
                <h3>CAPA Recommendation (ICH Q10)</h3>
              </div>
              {ai.capa_plan && (
                <div className="capa-tiers">
                  <div className="capa-tier containment">
                    <strong>1. Immediate Containment</strong>
                    <p>{ai.capa_plan.containment}</p>
                  </div>
                  <div className="capa-tier corrective">
                    <strong>2. Corrective Actions (CA)</strong>
                    <p>{ai.capa_plan.corrective_actions}</p>
                  </div>
                  <div className="capa-tier preventive">
                    <strong>3. Preventive Actions (PA)</strong>
                    <p>{ai.capa_plan.preventive_actions}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {ai.ai_summary && (
            <div className="executive-summary-banner">
              <ShieldAlert size={18} />
              <div>
                <strong>Executive Complaint Summary</strong>
                <p>{ai.ai_summary}</p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default RiskAssessmentPanel;
