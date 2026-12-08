import { createSlice } from "@reduxjs/toolkit";

export const initialComplaintForm = {
  complaintSource: "",
  customerName: "",
  productName: "",
  productStrength: "",
  batchNumber: "",
  manufacturingDate: "",
  expiryDate: "",
  quantityAffected: "",
  quantityUnit: "kg",
  complaintType: "",
  complaintDate: "",
  description: "",
  severity: "",
  priority: "",
};

const initialState = {
  complaintsList: [],
  loadingComplaints: false,
  form: { ...initialComplaintForm },
  extraction: {
    isExtracting: false,
    progress: 0,
    statusMessage: "",
  },
  aiAssessment: {
    completeness_score: 0,
    missing_fields: [],
    has_adverse_event: false,
    is_duplicate: false,
    duplicate_matched_number: null,
    risk_level: null,
    risk_justification: "",
    root_causes: null,
    capa_plan: null,
    ai_summary: "",
  },
  chat: {
    messages: [
      {
        sender: "ai",
        text: "Upload a complaint document or paste text above. I will automatically extract the details and populate the form for you.",
      },
    ],
    isTyping: false,
  },
  llmStatus: {
    connected: false,
    mode: "heuristic_fallback",
    primary_model: "gemma2-9b-it",
    fallback_model: "llama-3.3-70b-versatile",
  },
  activeView: "dashboard", // 'dashboard' | 'log' | 'complaints' | 'ai'
};

const complaintSlice = createSlice({
  name: "complaint",
  initialState,
  reducers: {
    setActiveView: (state, action) => {
      state.activeView = action.payload;
    },
    setComplaintsList: (state, action) => {
      state.complaintsList = action.payload;
      state.loadingComplaints = false;
    },
    setLoadingComplaints: (state, action) => {
      state.loadingComplaints = action.payload;
    },
    addComplaintRecord: (state, action) => {
      state.complaintsList = [action.payload, ...state.complaintsList];
    },
    updateComplaintRecordStatus: (state, action) => {
      const { id, status } = action.payload;
      state.complaintsList = state.complaintsList.map((c) =>
        c.id === id ? { ...c, status } : c
      );
    },
    removeComplaintRecord: (state, action) => {
      state.complaintsList = state.complaintsList.filter(
        (c) => c.id !== action.payload
      );
    },
    updateFormField: (state, action) => {
      const { name, value } = action.payload;
      state.form[name] = value;
    },
    setFormFromRecord: (state, action) => {
      const rec = action.payload;
      state.form = {
        complaintSource: rec.source || "",
        customerName: rec.customer || "",
        productName: rec.product || "",
        productStrength: rec.strength || "",
        batchNumber: rec.batch_number || "",
        manufacturingDate: rec.manufacturing_date || "",
        expiryDate: rec.expiry_date || "",
        quantityAffected: rec.quantity != null ? String(rec.quantity) : "",
        quantityUnit: rec.quantity_unit || "units",
        complaintType: rec.complaint_type || "",
        complaintDate: rec.complaint_date || "",
        description: rec.description || "",
        severity: rec.severity || "",
        priority: rec.priority || "",
      };
      if (rec.ai_risk_level) {
        state.aiAssessment = {
          completeness_score: rec.ai_completeness_score || 0,
          missing_fields: rec.ai_missing_fields || [],
          has_adverse_event: Boolean(rec.has_adverse_event),
          is_duplicate: Boolean(rec.is_duplicate),
          duplicate_matched_number: rec.duplicate_matched_number || null,
          risk_level: rec.ai_risk_level,
          risk_justification: rec.ai_risk_justification || "",
          root_causes: rec.ai_root_causes || null,
          capa_plan: rec.ai_capa_plan || null,
          ai_summary: rec.ai_summary || "",
        };
      }
    },
    resetFormState: (state) => {
      state.form = { ...initialComplaintForm };
      state.aiAssessment = { ...initialState.aiAssessment };
      state.extraction = { ...initialState.extraction };
    },
    setExtractionProgress: (state, action) => {
      state.extraction.isExtracting = true;
      state.extraction.progress = action.payload.progress;
      state.extraction.statusMessage =
        action.payload.statusMessage || "Analyzing document content...";
    },
    failExtraction: (state, action) => {
      state.extraction.isExtracting = false;
      state.extraction.progress = 0;
      state.extraction.statusMessage = action.payload || "Extraction failed.";
    },
    finishExtraction: (state, action) => {
      state.extraction.isExtracting = false;
      state.extraction.progress = 100;
      state.extraction.statusMessage =
        "Extraction & AI Risk Assessment complete!";

      const payload = action.payload || {};
      const f = payload.fields || {};

      state.form = {
        complaintSource: f.source || "",
        customerName: f.customer || "",
        productName: f.product || "",
        productStrength: f.strength || "",
        batchNumber: f.batch_number || "",
        manufacturingDate: f.manufacturing_date || "",
        expiryDate: f.expiry_date || "",
        quantityAffected: f.quantity != null ? String(f.quantity) : "",
        quantityUnit: f.quantity_unit || "units",
        complaintType: f.complaint_type || "",
        complaintDate: f.complaint_date || "",
        description: f.description || "",
        severity: f.severity || "",
        priority: f.priority || "",
      };

      state.aiAssessment = {
        completeness_score: payload.completeness_score ?? 0,
        missing_fields: payload.missing_fields || [],
        has_adverse_event: Boolean(payload.has_adverse_event),
        is_duplicate: Boolean(payload.is_duplicate),
        duplicate_matched_number: payload.duplicate_matched_number || null,
        risk_level: payload.risk_level || "Medium",
        risk_justification: payload.risk_justification || "",
        root_causes: payload.root_causes || null,
        capa_plan: payload.capa_plan || null,
        ai_summary: payload.ai_summary || "",
      };

      const dupMsg = payload.is_duplicate
        ? ` Duplicate warning: matches ${payload.duplicate_matched_number}.`
        : "";
      const aeMsg = payload.has_adverse_event
        ? " SAFETY ALERT: Potential Adverse Event flagged for 24h PV review!"
        : "";

      state.chat.messages.push({
        sender: "ai",
        text: `Extracted complaint details for ${
          f.product || "product"
        } and completed AI Risk Assessment (${
          payload.risk_level || "Medium"
        } Risk, ${
          payload.completeness_score ?? 0
        }% GxP Completeness).${dupMsg}${aeMsg}`,
      });
    },
    addChatMessage: (state, action) => {
      state.chat.messages.push(action.payload);
    },
    setChatTyping: (state, action) => {
      state.chat.isTyping = action.payload;
    },
    setLlmStatus: (state, action) => {
      state.llmStatus = action.payload;
    },
  },
});

export const {
  setActiveView,
  setComplaintsList,
  setLoadingComplaints,
  addComplaintRecord,
  updateComplaintRecordStatus,
  removeComplaintRecord,
  updateFormField,
  setFormFromRecord,
  resetFormState,
  setExtractionProgress,
  failExtraction,
  finishExtraction,
  addChatMessage,
  setChatTyping,
  setLlmStatus,
} = complaintSlice.actions;

export default complaintSlice.reducer;
