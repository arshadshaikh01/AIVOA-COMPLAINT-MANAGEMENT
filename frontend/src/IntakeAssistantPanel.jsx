import { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  setExtractionProgress,
  failExtraction,
  finishExtraction,
  addChatMessage,
  setChatTyping,
} from "./store/complaintSlice";
import { processDocument, processText, sendCopilotChat } from "./services/api";
import {
  Sparkles,
  UploadCloud,
  FileText,
  Info,
  Send,
  FileCode,
  Bot,
} from "lucide-react";

function IntakeAssistantPanel({ onOpenSamples }) {
  const dispatch = useDispatch();
  const extraction = useSelector((state) => state.complaint.extraction);
  const chat = useSelector((state) => state.complaint.chat);
  const form = useSelector((state) => state.complaint.form);
  const aiAssessment = useSelector((state) => state.complaint.aiAssessment);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const handleFileUpload = async (file) => {
    if (!file) return;
    dispatch(
      setExtractionProgress({
        progress: 15,
        statusMessage: `Reading "${file.name}"...`,
      })
    );

    const formData = new FormData();
    formData.append("file", file);

    try {
      const t1 = setTimeout(() => {
        dispatch(
          setExtractionProgress({
            progress: 48,
            statusMessage:
              "Analyzing document content and extracting key details...",
          })
        );
      }, 450);

      const t2 = setTimeout(() => {
        dispatch(
          setExtractionProgress({
            progress: 82,
            statusMessage:
              "Running LangGraph Risk Assessment, 6M RCA & CAPA planning...",
          })
        );
      }, 1050);

      const response = await processDocument(formData);
      clearTimeout(t1);
      clearTimeout(t2);
      dispatch(finishExtraction(response.data));
    } catch (error) {
      const detail = error.response?.data?.detail || error.message;
      dispatch(failExtraction(`Extraction failed: ${detail}`));
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handlePasteSubmit = async () => {
    if (!pasteText.trim()) return;
    dispatch(
      setExtractionProgress({
        progress: 20,
        statusMessage: "Analyzing pasted complaint text via LangGraph...",
      })
    );
    setShowPasteBox(false);

    try {
      const t1 = setTimeout(() => {
        dispatch(
          setExtractionProgress({
            progress: 65,
            statusMessage:
              "Extracting QMS entities and computing ICH Q9 Risk Assessment...",
          })
        );
      }, 450);

      const response = await processText(pasteText);
      clearTimeout(t1);
      dispatch(finishExtraction(response.data));
      setPasteText("");
    } catch (error) {
      const detail = error.response?.data?.detail || error.message;
      dispatch(failExtraction(`Extraction failed: ${detail}`));
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const userText = chatInput.trim();
    dispatch(addChatMessage({ sender: "user", text: userText }));
    setChatInput("");
    dispatch(setChatTyping(true));

    try {
      const res = await sendCopilotChat(userText, { form, aiAssessment });
      dispatch(setChatTyping(false));
      dispatch(addChatMessage({ sender: "ai", text: res.reply }));
    } catch {
      dispatch(setChatTyping(false));
      dispatch(
        addChatMessage({
          sender: "ai",
          text: "Unable to reach the AI Copilot endpoint. Check that FastAPI is running on port 8000.",
        })
      );
    }
  };

  return (
    <aside className="ai-intake-card">
      <div className="ai-intake-header">
        <div className="ai-intake-title">
          <Sparkles size={18} className="sparkle-icon" />
          <h3>AI Complaint Intake Assistant</h3>
        </div>
        <div className="ai-header-right">
          <button
            type="button"
            className="sample-trigger-btn"
            onClick={onOpenSamples}
          >
            <FileCode size={13} /> Samples
          </button>
          <span className="beta-badge">BETA</span>
        </div>
      </div>

      {/* Drag & Drop Zone */}
      <div
        className={`dropzone-box ${dragOver ? "drag-active" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <div className="dropzone-icon">
          <UploadCloud size={22} />
        </div>
        <p className="dropzone-text">Drag &amp; drop complaint document here</p>
        <label className="dropzone-browse">
          or click to browse
          <input
            type="file"
            accept=".pdf,.docx,.doc,.eml,.txt"
            hidden
            onChange={(e) => {
              if (e.target.files?.[0]) {
                handleFileUpload(e.target.files[0]);
                e.target.value = "";
              }
            }}
          />
        </label>
      </div>

      <div className="or-divider">
        <span>OR</span>
      </div>

      <button
        type="button"
        className="paste-toggle-btn"
        onClick={() => setShowPasteBox((prev) => !prev)}
      >
        <FileText size={15} />
        Paste Complaint Text / Email
      </button>

      {showPasteBox && (
        <div className="paste-box">
          <textarea
            rows={4}
            placeholder="Paste raw customer email, hospital report, or complaint narrative..."
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
          <div className="paste-actions">
            <button
              type="button"
              className="paste-cancel"
              onClick={() => setShowPasteBox(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="paste-submit"
              onClick={handlePasteSubmit}
            >
              Extract &amp; Populate Form
            </button>
          </div>
        </div>
      )}

      <div className="supported-formats-bar">
        <Info size={15} />
        <div>
          <strong>Supported formats: PDF, DOCX, TXT, EML</strong>
          <span>Max file size: 10MB</span>
        </div>
      </div>

      {/* Extraction Progress */}
      <div className="extraction-progress-block">
        <div className="progress-labels">
          <span>EXTRACTION PROGRESS</span>
          <span>{extraction.progress}%</span>
        </div>
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${extraction.progress}%` }}
          />
        </div>
        <p className="progress-status">
          {extraction.statusMessage ||
            "Upload a document or paste text to run automated LangGraph extraction."}
        </p>
      </div>

      {/* AI Assistant Chat Section */}
      <div className="chat-section-label">AI ASSISTANT</div>

      <div className="chat-container">
        <div className="chat-messages">
          {chat.messages.map((msg, idx) => (
            <div
              key={idx}
              className={`chat-bubble-row ${
                msg.sender === "user" ? "user-row" : "ai-row"
              }`}
            >
              {msg.sender === "ai" && (
                <div className="chat-bot-avatar">
                  <Bot size={14} />
                </div>
              )}
              <div
                className={`chat-bubble ${
                  msg.sender === "user" ? "user-bubble" : "ai-bubble"
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {chat.isTyping && (
            <div className="chat-bubble-row ai-row">
              <div className="chat-bot-avatar">
                <Bot size={14} />
              </div>
              <div className="chat-bubble ai-bubble typing-bubble">
                Analyzing complaint context...
              </div>
            </div>
          )}
        </div>

        <form className="chat-input-bar" onSubmit={handleSendChat}>
          <input
            type="text"
            placeholder="Ask me anything about this complaint..."
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
          />
          <button type="submit" aria-label="Send message">
            <Send size={15} />
          </button>
        </form>
      </div>

      <p className="ai-disclaimer">
        AI responses may contain errors. Please verify information.
      </p>
    </aside>
  );
}

export default IntakeAssistantPanel;
