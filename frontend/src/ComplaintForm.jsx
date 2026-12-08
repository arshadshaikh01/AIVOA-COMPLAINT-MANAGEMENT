import { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  updateFormField,
  resetFormState,
  addComplaintRecord,
} from "./store/complaintSlice";
import {
  ArrowLeft,
  Save,
  RotateCcw,
  ClipboardList,
  BrainCircuit,
} from "lucide-react";
import { createComplaint } from "./services/api";
import IntakeAssistantPanel from "./IntakeAssistantPanel";
import RiskAssessmentPanel from "./RiskAssessmentPanel";
import "./ComplaintForm.css";

function ComplaintForm({ onBack, onOpenSamples }) {
  const dispatch = useDispatch();
  const form = useSelector((state) => state.complaint.form);
  const aiAssessment = useSelector((state) => state.complaint.aiAssessment);
  const isExtracting = useSelector(
    (state) => state.complaint.extraction.isExtracting
  );

  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [subTab, setSubTab] = useState("workspace"); // 'workspace' | 'risk'

  const handleChange = (e) => {
    const { name, value } = e.target;
    dispatch(updateFormField({ name, value }));
    setMessage("");
    setIsError(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const requiredFields = [
      "complaintSource",
      "customerName",
      "productName",
      "batchNumber",
      "complaintType",
      "complaintDate",
      "description",
      "severity",
      "priority",
    ];

    const missing = requiredFields.filter(
      (field) => !String(form[field] || "").trim()
    );

    if (missing.length > 0) {
      setIsError(true);
      setMessage("Please complete all required fields marked with *.");
      return;
    }

    if (
      form.quantityAffected &&
      (!Number.isInteger(Number(form.quantityAffected)) ||
        Number(form.quantityAffected) < 0)
    ) {
      setIsError(true);
      setMessage("Please enter a valid non-negative whole quantity.");
      return;
    }

    setIsSubmitting(true);
    setMessage("");
    setIsError(false);

    try {
      const complaintData = {
        source: form.complaintSource,
        customer: form.customerName,
        product: form.productName,
        strength: form.productStrength || null,
        batch_number: form.batchNumber,
        manufacturing_date: form.manufacturingDate || null,
        expiry_date: form.expiryDate || null,
        quantity: form.quantityAffected ? Number(form.quantityAffected) : null,
        quantity_unit: form.quantityUnit || "units",
        complaint_type: form.complaintType,
        complaint_date: form.complaintDate,
        description: form.description,
        severity: form.severity,
        priority: form.priority,
        status: "Pending Triage",
        ai_completeness_score: aiAssessment.completeness_score || 0,
        ai_missing_fields: aiAssessment.missing_fields || [],
        ai_risk_level: aiAssessment.risk_level || null,
        ai_risk_justification: aiAssessment.risk_justification || null,
        ai_root_causes: aiAssessment.root_causes || null,
        ai_capa_plan: aiAssessment.capa_plan || null,
        ai_summary: aiAssessment.ai_summary || null,
        has_adverse_event: Boolean(aiAssessment.has_adverse_event),
        is_duplicate: Boolean(aiAssessment.is_duplicate),
        duplicate_matched_number:
          aiAssessment.duplicate_matched_number || null,
      };

      const savedComplaint = await createComplaint(complaintData);
      dispatch(addComplaintRecord(savedComplaint));

      setIsError(false);
      setMessage(
        `Success! Complaint ${savedComplaint.complaint_number} saved to PostgreSQL QMS.`
      );
      dispatch(resetFormState());
    } catch (error) {
      console.error("Complaint submission error:", error);
      setIsError(true);
      setMessage(
        error.response?.data?.detail ||
          "Unable to save complaint. Please check your backend connection and try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    dispatch(resetFormState());
    setMessage("");
    setIsError(false);
  };

  const update = (name, label, type = "text", required = false, placeholder = "") => (
    <div className="form-field">
      <label htmlFor={name}>
        {label} {required && <span>*</span>}
      </label>

      <input
        id={name}
        name={name}
        type={type}
        value={form[name] ?? ""}
        onChange={handleChange}
        required={required}
        placeholder={placeholder || "Awaiting AI extraction..."}
        className={isExtracting ? "extracting-shimmer" : ""}
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? "1" : undefined}
      />
    </div>
  );

  const choose = (name, label, options, required = false) => (
    <div className="form-field">
      <label htmlFor={name}>
        {label} {required && <span>*</span>}
      </label>

      <select
        id={name}
        name={name}
        value={form[name] ?? ""}
        onChange={handleChange}
        required={required}
      >
        <option value="">Awaiting AI extraction...</option>

        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="complaint-page">
      <div className="form-topbar">
        <button
          className="back-btn"
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
        >
          <ArrowLeft size={17} /> Back to Dashboard
        </button>

        <div className="form-topbar-right">
          <div className="subtab-switcher">
            <button
              type="button"
              className={`subtab-btn ${subTab === "workspace" ? "active" : ""}`}
              onClick={() => setSubTab("workspace")}
            >
              <ClipboardList size={14} /> Intake Workspace
            </button>
            <button
              type="button"
              className={`subtab-btn ${subTab === "risk" ? "active" : ""}`}
              onClick={() => setSubTab("risk")}
            >
              <BrainCircuit size={14} /> AI Copilot Risk &amp; CAPA
            </button>
          </div>
          <span className="pending-label">Pending Triage</span>
        </div>
      </div>

      {subTab === "risk" ? (
        <div className="full-risk-view">
          <div className="form-heading">
            <div className="form-heading-icon">
              <BrainCircuit size={25} />
            </div>
            <div>
              <h1>AI Copilot Risk Assessment &amp; CAPA</h1>
              <p>
                ICH Q9 Quality Risk Classification, GxP Completeness, Duplicate
                Detection, 6M Root Cause Analysis &amp; 3-Tier CAPA Plan.
              </p>
            </div>
          </div>
          <RiskAssessmentPanel />
        </div>
      ) : (
        <div className="complaint-split-grid">
          {/* Left Column: Log Customer Complaint Form + Inline AI Risk Assessment */}
          <div className="complaint-left-col">
            <div className="form-heading">
              <div className="form-heading-icon">
                <ClipboardList size={25} />
              </div>

              <div>
                <h1>Log Customer Complaint</h1>
                <p>API &amp; FDF Quality Assurance Module</p>
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              <section className="form-section">
                <h3>1. ORIGIN &amp; CUSTOMER DETAILS</h3>

                <div className="form-grid">
                  {choose(
                    "complaintSource",
                    "Complaint Source",
                    ["Email", "Phone", "Website", "In Person", "Hospital / Pharmacy", "Other"],
                    true
                  )}

                  {update("customerName", "Customer Name", "text", true)}
                </div>
              </section>

              <section className="form-section">
                <h3>2. PRODUCT &amp; BATCH IDENTIFICATION</h3>

                <div className="form-grid">
                  {update("productName", "Product Name", "text", true)}

                  {update("productStrength", "Product Strength / Grade")}

                  {update("batchNumber", "Batch / Lot Number", "text", true)}

                  {update("manufacturingDate", "Manufacturing Date", "date")}

                  {update("expiryDate", "Expiry Date", "date")}

                  <div className="form-field">
                    <label htmlFor="quantityAffected">Quantity Affected</label>
                    <div className="qty-input-group">
                      <input
                        id="quantityAffected"
                        name="quantityAffected"
                        type="number"
                        value={form.quantityAffected ?? ""}
                        onChange={handleChange}
                        placeholder="0"
                        min="0"
                        step="1"
                      />
                      <input
                        aria-label="Quantity Unit"
                        name="quantityUnit"
                        type="text"
                        className="qty-unit-input"
                        value={form.quantityUnit ?? "kg"}
                        onChange={handleChange}
                        placeholder="kg"
                      />
                    </div>
                  </div>
                </div>
              </section>

              <section className="form-section">
                <h3>3. COMPLAINT DETAILS</h3>

                <div className="form-grid">
                  {choose(
                    "complaintType",
                    "Complaint Type",
                    [
                      "Packaging Defect",
                      "Product Quality",
                      "Damaged Product",
                      "Contamination",
                      "Labeling Issue",
                      "Other",
                    ],
                    true
                  )}

                  {update("complaintDate", "Complaint Date", "date", true)}
                </div>

                <div className="form-field full-field">
                  <label htmlFor="description">
                    Detailed Complaint Description <span>*</span>
                  </label>

                  <textarea
                    id="description"
                    name="description"
                    rows="4"
                    value={form.description ?? ""}
                    onChange={handleChange}
                    placeholder="Awaiting AI extraction..."
                    className={isExtracting ? "extracting-shimmer" : ""}
                    required
                  />
                </div>
              </section>

              <section className="form-section">
                <h3>4. INITIAL ASSESSMENT &amp; PRIORITY</h3>

                <div className="form-grid">
                  {choose(
                    "severity",
                    "Initial Severity",
                    ["Low", "Medium", "High", "Critical"],
                    true
                  )}

                  {choose(
                    "priority",
                    "Priority",
                    ["Low", "Medium", "High", "Urgent"],
                    true
                  )}
                </div>
              </section>

              {message && (
                <div
                  className={`form-message ${isError ? "error-msg" : "success-msg"}`}
                  role="status"
                >
                  {message}
                </div>
              )}

              <div className="form-actions">
                <button
                  type="button"
                  className="reset-btn"
                  onClick={handleReset}
                  disabled={isSubmitting}
                >
                  <RotateCcw size={16} /> Reset Form
                </button>

                <button
                  type="submit"
                  className="save-btn"
                  disabled={isSubmitting}
                >
                  <Save size={17} />
                  {isSubmitting ? "Saving..." : "Save Complaint"}
                </button>
              </div>
            </form>

            {/* Inline AI Copilot Risk Assessment card populated alongside the form */}
            <RiskAssessmentPanel
              compact
              onViewFull={() => setSubTab("risk")}
            />
          </div>

          {/* Right Column: AI Complaint Intake Assistant */}
          <div className="complaint-right-col">
            <IntakeAssistantPanel onOpenSamples={onOpenSamples} />
          </div>
        </div>
      )}
    </div>
  );
}

export default ComplaintForm;
