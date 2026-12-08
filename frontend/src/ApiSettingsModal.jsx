import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setLlmStatus } from "./store/complaintSlice";
import { setGroqApiKey } from "./services/api";
import { KeyRound, X, CheckCircle2 } from "lucide-react";

function ApiSettingsModal({ isOpen, onClose }) {
  const dispatch = useDispatch();
  const llmStatus = useSelector((state) => state.complaint.llmStatus);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleApply = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await setGroqApiKey(apiKey);
      dispatch(setLlmStatus(res.llm));
      onClose();
    } catch (err) {
      console.error("Failed to set Groq API key:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-card modal-sm">
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-blue">
              <KeyRound size={18} />
            </div>
            <div>
              <h3>Groq LLM Configuration</h3>
              <p>
                Primary: {llmStatus.primary_model} • Fallback:{" "}
                {llmStatus.fallback_model}
              </p>
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="llm-status-banner">
          <CheckCircle2
            size={16}
            className={llmStatus.connected ? "icon-green" : "icon-amber"}
          />
          <span>
            Active Engine:{" "}
            <strong>
              {llmStatus.connected
                ? `Groq Cloud (${llmStatus.primary_model})`
                : "Offline Heuristic Fallback"}
            </strong>
          </span>
        </div>

        <form onSubmit={handleApply} className="api-key-form">
          <label htmlFor="groqKeyInput">
            Groq API Key (console.groq.com)
          </label>
          <input
            id="groqKeyInput"
            type="password"
            placeholder="gsk_..."
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          <small>
            Applies in backend memory for live Groq inference, or set{" "}
            <code>GROQ_API_KEY</code> in <code>backend/.env</code>.
          </small>

          <div className="modal-footer-btns">
            <button type="button" className="reset-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="save-btn" disabled={saving}>
              {saving ? "Applying..." : "Apply Key"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ApiSettingsModal;
