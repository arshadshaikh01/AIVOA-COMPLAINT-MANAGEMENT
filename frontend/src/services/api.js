import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

const API = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

export const getComplaints = async () => {
  const response = await API.get("/complaints/");
  return response.data;
};

export const createComplaint = async (complaintData) => {
  const response = await API.post("/complaints/", complaintData);
  return response.data;
};

export const updateComplaintStatus = async (complaintId, status) => {
  const response = await API.patch(`/complaints/${complaintId}/status`, { status });
  return response.data;
};

export const deleteComplaint = async (complaintId) => {
  const response = await API.delete(`/complaints/${complaintId}`);
  return response.data;
};

export const getLlmStatus = async () => {
  const response = await API.get("/ai/llm-status");
  return response.data;
};

export const setGroqApiKey = async (apiKey) => {
  const response = await API.post("/ai/set-api-key", { api_key: apiKey });
  return response.data;
};

export const processDocument = async (formData) => {
  const response = await API.post("/ai/process-document", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const processText = async (textContent) => {
  const response = await API.post("/ai/process-text", { text_content: textContent });
  return response.data;
};

export const sendCopilotChat = async (message, complaintContext) => {
  const response = await API.post("/ai/chat", {
    message,
    complaint_context: complaintContext,
  });
  return response.data;
};

export const fetchSamples = async () => {
  const response = await API.get("/samples/");
  return response.data;
};

export const fetchSampleContent = async (sampleId) => {
  const response = await API.get(`/samples/${sampleId}`);
  return response.data;
};

export const getSampleDownloadUrl = (sampleId) =>
  `${API_BASE_URL}/samples/${sampleId}/download`;

export default API;
