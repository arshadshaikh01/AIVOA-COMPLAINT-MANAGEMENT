import os
from fastapi.testclient import TestClient
from app.main import app


def run_smoke_tests():
    client = TestClient(app)

    health = client.get("/api/health")
    assert health.status_code == 200
    print("Health:", health.json())

    llm = client.get("/api/ai/llm-status")
    assert llm.status_code == 200
    print("LLM Status:", llm.json())

    samples = client.get("/api/samples/")
    assert samples.status_code == 200
    print("Samples:", [s["filename"] for s in samples.json()])

    samples_dir = os.path.join("app", "samples")
    for fname in [
        "sample_1_api_contamination.pdf",
        "sample_3_packaging_defect.docx",
        "sample_4_adverse_event.eml",
    ]:
        with open(os.path.join(samples_dir, fname), "rb") as f:
            resp = client.post("/api/ai/process-document", files={"file": (fname, f)})
        assert resp.status_code == 200, resp.text
        d = resp.json()["data"]
        print(
            f"{fname} -> product={d['fields']['product']} | "
            f"batch={d['fields']['batch_number']} | risk={d['risk_level']} | "
            f"completeness={d['completeness_score']}% | ae={d['has_adverse_event']}"
        )

    r_create = client.post(
        "/api/complaints/",
        json={
            "source": "Email",
            "customer": "QA Test Lab",
            "product": "Atorvastatin",
            "strength": "20 mg",
            "batch_number": "VERIFY-PG-001",
            "manufacturing_date": "2026-01-20",
            "expiry_date": "2028-01-19",
            "quantity": 45,
            "quantity_unit": "packs",
            "complaint_type": "Product Quality",
            "complaint_date": "2026-10-07",
            "description": "Verification test record",
            "severity": "High",
            "priority": "High",
            "ai_completeness_score": 100,
            "ai_risk_level": "High",
        },
    )
    assert r_create.status_code == 200, r_create.text
    created = r_create.json()
    cid = created["id"]
    print("Created in Postgres:", created["complaint_number"])

    r_dup = client.post(
        "/api/ai/process-text",
        json={
            "text_content": (
                "Product Name: Atorvastatin\n"
                "Batch/Lot Number: VERIFY-PG-001\n"
                "Customer Name: Another Clinic\n"
                "Quantity Affected: 10 packs\n"
                "Complaint Type: Product Quality\n"
                "COMPLAINT DESCRIPTION: Duplicate check test."
            )
        },
    )
    assert r_dup.status_code == 200
    dup_data = r_dup.json()["data"]
    print("Duplicate detected:", dup_data["is_duplicate"], dup_data["duplicate_matched_number"])
    assert dup_data["is_duplicate"] is True

    r_patch = client.patch(
        f"/api/complaints/{cid}/status", json={"status": "Under Investigation"}
    )
    assert r_patch.status_code == 200
    print("Patched status:", r_patch.json()["status"])

    r_chat = client.post(
        "/api/ai/chat",
        json={
            "message": "What CAPA actions are recommended?",
            "complaint_context": {
                "form": {"productName": "Atorvastatin", "batchNumber": "ATV-2026-718B"},
                "aiAssessment": {
                    "risk_level": "Critical",
                    "capa_plan": {
                        "containment": "Quarantine lot",
                        "corrective_actions": "HPLC retest",
                        "preventive_actions": "Update SOP",
                    },
                },
            },
        },
    )
    assert r_chat.status_code == 200
    print("Chat reply OK:", len(r_chat.json()["reply"]) > 20)

    r_del = client.delete(f"/api/complaints/{cid}")
    assert r_del.status_code == 200
    print("Cleaned up test record:", r_del.json())
    print("ALL SMOKE TESTS PASSED!")


if __name__ == "__main__":
    run_smoke_tests()
