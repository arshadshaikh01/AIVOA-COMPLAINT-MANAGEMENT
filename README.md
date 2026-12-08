# AIVOA - AI-Powered Customer Complaint Management System
### Pharmaceutical Quality Management System (API & FDF Quality Assurance Module)

An end-to-end AI-powered Customer Complaint Management System built for pharmaceutical manufacturing (API and Finished Dosage Forms) adhering to **21 CFR Part 211**, **ICH Q7**, **ICH Q9 (Quality Risk Management)**, and **ICH Q10 (CAPA)**.

---

## Tech Stack
- **Frontend:** React 19 + Vite + Redux Toolkit (`@reduxjs/toolkit`, `react-redux`) + Google Inter font
- **Backend:** Python 3.11 + FastAPI + SQLAlchemy
- **AI Agent Framework:** LangGraph (`StateGraph` 6-node workflow)
- **LLM Engine:** Groq API (`gemma2-9b-it` primary, `llama-3.3-70b-versatile` fallback, plus built-in heuristic fallback)
- **Database:** PostgreSQL (`psycopg`)

---

## Features Implemented
1. **AI Complaint Intake Assistant**
   - Drag & drop `PDF`, `DOCX`, `EML`, and `TXT` files (up to 10MB) or paste raw text/emails.
   - Real-time extraction progress bar and contextual AI Copilot chat.
   - 4 realistic pre-built pharma complaint samples (`PDF`, `TXT`, `DOCX`, `EML`).
2. **Automated Log Customer Complaint Form (Redux)**
   - Populates Origin & Customer Details, Product & Batch Identification, Complaint Details, and Initial Severity & Priority.
   - Saves directly to PostgreSQL with unique `AIVOA-XXXXXXXX` complaint numbers.
3. **AI Copilot Risk Assessment & Bonus QMS Features**
   - **AI Risk Classification** (ICH Q9 Critical / High / Medium / Low + Pharmacovigilance Adverse Event alert)
   - **Complaint Completeness Checker** (% GxP completeness score & missing fields)
   - **Duplicate Complaint Detection** (PostgreSQL batch-number cross-check)
   - **Root Cause Recommendation** (Ishikawa 6M: Man, Machine, Material, Method, Measurement, Milieu)
   - **CAPA Recommendation** (3-Tier: Immediate Containment, Corrective Actions, Preventive Actions)
   - **Executive Complaint Summary**

---

## How to Run

### 1. Backend (FastAPI + LangGraph + PostgreSQL)
```powershell
cd C:\Users\Arshad\AIVOA-COMPLAINT-MANAGEMENT\backend
.\venv\Scripts\activate
# Ensure DATABASE_URL and optional GROQ_API_KEY are set in backend\.env
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
API Swagger Docs: `http://127.0.0.1:8000/docs`

### 2. Frontend (React + Vite + Redux)
```powershell
cd C:\Users\Arshad\AIVOA-COMPLAINT-MANAGEMENT\frontend
npm run dev
```
Web Application: `http://localhost:5173`
