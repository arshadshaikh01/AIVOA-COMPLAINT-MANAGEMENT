import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import {
  setExtractionProgress,
  failExtraction,
  finishExtraction,
} from "./store/complaintSlice";
import {
  fetchSamples,
  fetchSampleContent,
  processText,
  getSampleDownloadUrl,
} from "./services/api";
import { FileCode, X, ArrowRight, Download, Sparkles } from "lucide-react";

function SampleSelectorModal({ isOpen, onClose }) {
  const dispatch = useDispatch();
  const [samples, setSamples] = useState([]);
  const [loadingId, setLoadingId] = useState(null);

  useEffect(() => {
    if (isOpen) {
      fetchSamples()
        .then(setSamples)
        .catch((err) => console.error("Failed to fetch samples:", err));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLoadSample = async (sampleId) => {
    setLoadingId(sampleId);
    try {
      dispatch(
        setExtractionProgress({
          progress: 20,
          statusMessage: "Loading sample document...",
        })
      );
      const data = await fetchSampleContent(sampleId);
      onClose();

      const t1 = setTimeout(() => {
        dispatch(
          setExtractionProgress({
            progress: 65,
            statusMessage:
              "Running LangGraph extraction, completeness & CAPA workflow...",
          })
        );
      }, 450);

      const res = await processText(data.content);
      clearTimeout(t1);
      dispatch(finishExtraction(res.data));
    } catch (err) {
      dispatch(
        failExtraction(
          err.response?.data?.detail || "Failed to process sample."
        )
      );
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-amber">
              <FileCode size={18} />
            </div>
            <div>
              <h3>Realistic Pharmaceutical Complaint Samples</h3>
              <p>Click to run AI extraction or download PDF/DOCX/EML/TXT</p>
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="sample-list">
          {samples.map((s) => (
            <div className="sample-row" key={s.id}>
              <div
                className="sample-info"
                onClick={() => !loadingId && handleLoadSample(s.id)}
              >
                <span className="sample-type-tag">{s.type}</span>
                <h4>{s.title}</h4>
                <small>{s.filename}</small>
              </div>
              <div className="sample-actions">
                <a
                  href={getSampleDownloadUrl(s.id)}
                  download={s.filename}
                  className="sample-download-btn"
                  title={`Download ${s.filename}`}
                >
                  <Download size={15} />
                </a>
                <button
                  type="button"
                  className="sample-run-btn"
                  onClick={() => !loadingId && handleLoadSample(s.id)}
                  title="Extract & Populate Form"
                >
                  {loadingId === s.id ? (
                    <Sparkles size={15} className="spin-icon" />
                  ) : (
                    <ArrowRight size={15} />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default SampleSelectorModal;
