import { useCallback, useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  setActiveView,
  setComplaintsList,
  setLoadingComplaints,
  setFormFromRecord,
  updateComplaintRecordStatus,
  removeComplaintRecord,
  setLlmStatus,
} from "./store/complaintSlice";
import {
  getComplaints,
  updateComplaintStatus,
  deleteComplaint,
  getLlmStatus,
} from "./services/api";
import ComplaintForm from "./ComplaintForm";
import RiskAssessmentPanel from "./RiskAssessmentPanel";
import SampleSelectorModal from "./SampleSelectorModal";
import ApiSettingsModal from "./ApiSettingsModal";

import {
  LayoutDashboard,
  ClipboardList,
  FileText,
  ShieldCheck,
  Settings,
  Bell,
  Search,
  Plus,
  ArrowUpRight,
  CheckCircle,
  Clock,
  Activity,
  Sparkles,
  Menu,
  KeyRound,
  Trash2,
  Eye,
  X,
} from "lucide-react";

import "./App.css";

const STATUS_OPTIONS = [
  "Pending Triage",
  "Open",
  "Under Investigation",
  "CAPA Initiated",
  "Closed",
];

function App() {
  const dispatch = useDispatch();
  const activeView = useSelector((state) => state.complaint.activeView);
  const complaints = useSelector((state) => state.complaint.complaintsList);
  const llmStatus = useSelector((state) => state.complaint.llmStatus);

  const [searchQuery, setSearchQuery] = useState("");
  const [isSampleModalOpen, setIsSampleModalOpen] = useState(false);
  const [isApiModalOpen, setIsApiModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const loadAll = useCallback(() => {
    dispatch(setLoadingComplaints(true));
    getComplaints()
      .then((data) => dispatch(setComplaintsList(data)))
      .catch((err) => {
        console.error("Failed to fetch complaints:", err);
        dispatch(setLoadingComplaints(false));
      });
  }, [dispatch]);

  useEffect(() => {
    loadAll();
    getLlmStatus()
      .then((s) => dispatch(setLlmStatus(s)))
      .catch(() => {});
  }, [dispatch, loadAll]);

  const filteredComplaints = complaints.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.complaint_number?.toLowerCase().includes(q) ||
      c.customer?.toLowerCase().includes(q) ||
      c.product?.toLowerCase().includes(q) ||
      c.batch_number?.toLowerCase().includes(q) ||
      c.complaint_type?.toLowerCase().includes(q)
    );
  });

  const totalCount = complaints.length;
  const openCount = complaints.filter((c) =>
    ["Open", "Pending Triage"].includes(c.status)
  ).length;
  const investigatingCount = complaints.filter((c) =>
    ["Under Investigation", "CAPA Initiated", "Under Review"].includes(c.status)
  ).length;
  const closedCount = complaints.filter((c) => c.status === "Closed").length;
  const resolvedPct =
    totalCount > 0 ? Math.round((closedCount / totalCount) * 100) : 0;

  const stats = [
    {
      title: "Total Complaints",
      value: String(totalCount),
      change: "Live PostgreSQL QMS",
      icon: ClipboardList,
      color: "blue",
    },
    {
      title: "Pending / Open",
      value: String(openCount),
      change: "Needs QA triage",
      icon: Clock,
      color: "orange",
    },
    {
      title: "Under Investigation",
      value: String(investigatingCount),
      change: "RCA / CAPA active",
      icon: Activity,
      color: "purple",
    },
    {
      title: "Closed Complaints",
      value: String(closedCount),
      change: `${resolvedPct}% resolved`,
      icon: CheckCircle,
      color: "green",
    },
  ];

  const handleStatusChange = async (id, newStatus) => {
    try {
      await updateComplaintStatus(id, newStatus);
      dispatch(updateComplaintRecordStatus({ id, status: newStatus }));
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteComplaint(id);
      dispatch(removeComplaintRecord(id));
      if (selectedRecord?.id === id) setSelectedRecord(null);
    } catch (err) {
      console.error("Failed to delete complaint:", err);
    }
  };

  if (activeView === "log") {
    return (
      <>
        <ComplaintForm
          onBack={() => {
            dispatch(setActiveView("dashboard"));
            loadAll();
          }}
          onOpenSamples={() => setIsSampleModalOpen(true)}
        />
        <SampleSelectorModal
          isOpen={isSampleModalOpen}
          onClose={() => setIsSampleModalOpen(false)}
        />
        <ApiSettingsModal
          isOpen={isApiModalOpen}
          onClose={() => setIsApiModalOpen(false)}
        />
      </>
    );
  }

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <ShieldCheck size={25} />
          </div>
          <div>
            <h2>AIVOA</h2>
            <span>Quality Management</span>
          </div>
        </div>

        <p className="nav-label">WORKSPACE</p>

        <nav>
          <a
            className={`nav-item ${activeView === "dashboard" ? "active" : ""}`}
            onClick={() => dispatch(setActiveView("dashboard"))}
          >
            <LayoutDashboard size={19} />
            Dashboard
          </a>

          <a
            className={`nav-item ${activeView === "complaints" ? "active" : ""}`}
            onClick={() => dispatch(setActiveView("complaints"))}
          >
            <ClipboardList size={19} />
            Complaints ({totalCount})
          </a>

          <a
            className="nav-item"
            onClick={() => dispatch(setActiveView("log"))}
          >
            <Sparkles size={19} />
            AI Intake Assistant
          </a>

          <a
            className={`nav-item ${activeView === "ai" ? "active" : ""}`}
            onClick={() => dispatch(setActiveView("ai"))}
          >
            <FileText size={19} />
            Risk &amp; CAPA Copilot
          </a>
        </nav>

        <div className="sidebar-bottom">
          <a className="nav-item" onClick={() => setIsApiModalOpen(true)}>
            <Settings size={19} />
            Groq LLM Settings
          </a>

          <div className="user-profile">
            <div className="avatar">A</div>
            <div>
              <strong>QA Manager</strong>
              <span>API &amp; FDF QMS</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-title">
            <button className="mobile-menu" type="button">
              <Menu size={22} />
            </button>
            <div>
              <h2>
                {activeView === "complaints"
                  ? "QMS Complaint Register"
                  : activeView === "ai"
                  ? "AI Copilot Risk Assessment"
                  : "Dashboard Overview"}
              </h2>
              <p>
                Pharmaceutical Customer Complaint Management • 21 CFR Part 211 /
                ICH Q9
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="search-box">
              <Search size={17} />
              <input
                placeholder="Search batch, customer..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={`llm-pill-btn ${
                llmStatus.connected ? "connected" : "fallback"
              }`}
              onClick={() => setIsApiModalOpen(true)}
            >
              <KeyRound size={14} />
              <span>
                {llmStatus.connected
                  ? `Groq: ${llmStatus.primary_model}`
                  : "Set Groq Key"}
              </span>
            </button>

            <button className="notification-btn" type="button">
              <Bell size={20} />
              <span />
            </button>

            <div className="avatar">A</div>
          </div>
        </header>

        <section className="dashboard-body">
          {activeView === "ai" ? (
            <div className="ai-full-page">
              <div className="welcome-section">
                <div>
                  <h1>AI Copilot Risk Assessment &amp; CAPA</h1>
                  <p>
                    Completeness check, duplicate batch detection, Ishikawa 6M
                    Root Cause, and CAPA recommendations.
                  </p>
                </div>
                <button
                  className="primary-btn"
                  type="button"
                  onClick={() => dispatch(setActiveView("log"))}
                >
                  <Sparkles size={17} /> Open AI Intake Workspace
                </button>
              </div>
              <RiskAssessmentPanel />
            </div>
          ) : (
            <>
              <div className="welcome-section">
                <div>
                  <h1>Customer Complaints</h1>
                  <p>
                    Monitor, triage, and analyze API &amp; FDF pharmaceutical
                    complaints.
                  </p>
                </div>

                <button
                  className="primary-btn"
                  type="button"
                  onClick={() => dispatch(setActiveView("log"))}
                >
                  <Plus size={18} />
                  Log New Complaint
                </button>
              </div>

              {activeView === "dashboard" && (
                <div className="stats-grid">
                  {stats.map((stat) => {
                    const Icon = stat.icon;
                    return (
                      <div className="stat-card" key={stat.title}>
                        <div className="stat-top">
                          <span>{stat.title}</span>
                          <div className={`stat-icon ${stat.color}`}>
                            <Icon size={21} />
                          </div>
                        </div>
                        <h2>{stat.value}</h2>
                        <p>{stat.change}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div
                className={
                  activeView === "complaints" ? "single-panel" : "content-grid"
                }
              >
                <section className="complaint-panel">
                  <div className="panel-header">
                    <div>
                      <h3>
                        {activeView === "complaints"
                          ? "All Registered Complaints"
                          : "Recent Complaints"}
                      </h3>
                      <p>Live records stored in PostgreSQL QMS database</p>
                    </div>

                    {activeView === "dashboard" && (
                      <button
                        className="text-btn"
                        type="button"
                        onClick={() => dispatch(setActiveView("complaints"))}
                      >
                        View All <ArrowUpRight size={16} />
                      </button>
                    )}
                  </div>

                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Complaint ID</th>
                          <th>Customer</th>
                          <th>Product &amp; Batch</th>
                          <th>Type</th>
                          <th>Priority / Risk</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredComplaints.length > 0 ? (
                          (activeView === "dashboard"
                            ? filteredComplaints.slice(0, 6)
                            : filteredComplaints
                          ).map((item) => (
                            <tr key={item.id}>
                              <td className="complaint-id">
                                {item.complaint_number}
                              </td>
                              <td>{item.customer || "—"}</td>
                              <td>
                                <strong>{item.product || "—"}</strong>
                                <div className="batch-sub">
                                  Batch: {item.batch_number || "—"}
                                </div>
                              </td>
                              <td>{item.complaint_type || "—"}</td>
                              <td>
                                <span
                                  className={`priority ${(
                                    item.priority || "medium"
                                  ).toLowerCase()}`}
                                >
                                  {item.priority || "Medium"}
                                </span>
                                {item.ai_risk_level && (
                                  <div className="batch-sub">
                                    AI: {item.ai_risk_level}
                                  </div>
                                )}
                              </td>
                              <td>
                                <select
                                  className="status-select"
                                  value={item.status || "Pending Triage"}
                                  onChange={(e) =>
                                    handleStatusChange(item.id, e.target.value)
                                  }
                                >
                                  {STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="row-actions">
                                <button
                                  type="button"
                                  className="icon-action-btn"
                                  title="View details"
                                  onClick={() => setSelectedRecord(item)}
                                >
                                  <Eye size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-action-btn"
                                  title="Load into form"
                                  onClick={() => {
                                    dispatch(setFormFromRecord(item));
                                    dispatch(setActiveView("log"));
                                  }}
                                >
                                  <FileText size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-action-btn danger"
                                  title="Delete"
                                  onClick={() => handleDelete(item.id)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={7} className="empty-table-cell">
                              No complaints logged yet. Click &ldquo;Log New
                              Complaint&rdquo; or &ldquo;Open AI Assistant&rdquo;
                              to ingest your first complaint.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {activeView === "dashboard" && (
                  <section className="ai-panel">
                    <div className="ai-heading">
                      <div className="ai-icon">
                        <Sparkles size={23} />
                      </div>
                      <div>
                        <h3>AI Complaint Assistant</h3>
                        <span>LangGraph + Groq LLM Pipeline</span>
                      </div>
                    </div>

                    <div className="ai-content">
                      <h3>Let AI analyze your complaints</h3>
                      <p>
                        Upload a customer complaint PDF, DOCX, EML, or TXT.
                        LangGraph extracts QMS fields and prepares an ICH Q9
                        Risk &amp; CAPA assessment.
                      </p>

                      <div className="ai-feature">
                        <CheckCircle size={17} />
                        Automatic field extraction &amp; form auto-fill
                      </div>

                      <div className="ai-feature">
                        <CheckCircle size={17} />
                        GxP completeness &amp; duplicate batch detection
                      </div>

                      <div className="ai-feature">
                        <CheckCircle size={17} />
                        6M Ishikawa Root Cause &amp; CAPA recommendations
                      </div>

                      <button
                        className="ai-button"
                        type="button"
                        onClick={() => dispatch(setActiveView("log"))}
                      >
                        <Sparkles size={17} />
                        Open AI Assistant
                      </button>
                    </div>
                  </section>
                )}
              </div>
            </>
          )}
        </section>
      </main>

      {/* View Complaint Detail Modal */}
      {selectedRecord && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h3>{selectedRecord.complaint_number}</h3>
                <p>
                  {selectedRecord.product} • Batch{" "}
                  {selectedRecord.batch_number}
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setSelectedRecord(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="detail-grid">
              <div>
                <strong>Customer:</strong> {selectedRecord.customer}
              </div>
              <div>
                <strong>Source:</strong> {selectedRecord.source}
              </div>
              <div>
                <strong>Type:</strong> {selectedRecord.complaint_type}
              </div>
              <div>
                <strong>Severity / Priority:</strong> {selectedRecord.severity}{" "}
                / {selectedRecord.priority}
              </div>
              <div>
                <strong>AI Risk Level:</strong>{" "}
                {selectedRecord.ai_risk_level || "Not analyzed"}
              </div>
              <div>
                <strong>Completeness:</strong>{" "}
                {selectedRecord.ai_completeness_score ?? 0}%
              </div>
            </div>
            <div className="detail-desc">
              <strong>Description:</strong>
              <p>{selectedRecord.description}</p>
            </div>
            {selectedRecord.ai_summary && (
              <div className="detail-ai-box">
                <strong>AI Copilot Summary:</strong>
                <p>{selectedRecord.ai_summary}</p>
              </div>
            )}
          </div>
        </div>
      )}

      <SampleSelectorModal
        isOpen={isSampleModalOpen}
        onClose={() => setIsSampleModalOpen(false)}
      />
      <ApiSettingsModal
        isOpen={isApiModalOpen}
        onClose={() => setIsApiModalOpen(false)}
      />
    </div>
  );
}

export default App;
