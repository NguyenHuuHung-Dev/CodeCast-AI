from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient
from pydantic import SecretStr

from tests.api.conftest import OWNER, SERVICE_TOKEN
from tests.api.fakes import FakeDb
from worker.api.deps import get_db, get_settings
from worker.api.local_db import LocalDatabase
from worker.main import app
from worker.settings import Settings


def test_delete_video_job_removes_row_and_local_folder(tmp_path: Path) -> None:
    job_id = str(uuid4())
    video_dir = tmp_path / "videos" / job_id
    video_dir.mkdir(parents=True)
    (video_dir / "video.mp4").write_bytes(b"mp4-bytes")

    db = FakeDb()
    db.tables["generation_jobs"] = [
        {
            "id": job_id,
            "product_id": str(uuid4()),
            "job_type": "video",
            "status": "failed",
            "error": "render failed",
            "result_manifest": None,
        }
    ]
    settings = Settings(
        _env_file=None,
        n8n_service_token=SecretStr(SERVICE_TOKEN),
        video_output_dir=str(tmp_path / "videos"),
    )
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_settings] = lambda: settings
    try:
        res = TestClient(app).delete(f"/jobs/{job_id}", headers=OWNER)
    finally:
        app.dependency_overrides.clear()

    assert res.status_code == 204
    assert db.last("delete:generation_jobs") == {"id": f"eq.{job_id}"}
    assert not video_dir.exists()


def test_delete_job_rejects_crawl_and_running_video(client: TestClient, db: FakeDb) -> None:
    crawl_id = str(uuid4())
    db.tables["generation_jobs"] = [
        {"id": crawl_id, "job_type": "crawl", "status": "completed", "result_manifest": None}
    ]
    res_crawl = client.delete(f"/jobs/{crawl_id}", headers=OWNER)
    assert res_crawl.status_code == 409

    running_id = str(uuid4())
    db.tables["generation_jobs"] = [
        {"id": running_id, "job_type": "video", "status": "running", "result_manifest": None}
    ]
    res_running = client.delete(f"/jobs/{running_id}", headers=OWNER)
    assert res_running.status_code == 409


def test_local_database_delete_removes_only_matching_video_job(tmp_path: Path) -> None:
    ldb = LocalDatabase(tmp_path / "db.json", owner_id="owner-1")
    product = ldb.insert("products", {"website_url": "https://example.com", "name": "Demo"})
    pid = str(product["id"])
    j1 = ldb.insert(
        "generation_jobs",
        {"product_id": pid, "job_type": "video", "status": "failed", "idempotency_key": "k1"},
    )
    j2 = ldb.insert(
        "generation_jobs",
        {"product_id": pid, "job_type": "video", "status": "completed", "idempotency_key": "k2"},
    )

    removed = ldb.delete("generation_jobs", {"id": f"eq.{j1['id']}"})
    assert len(removed) == 1
    assert removed[0]["id"] == j1["id"]
    remaining = ldb.select("generation_jobs", {"product_id": f"eq.{pid}"})
    assert [row["id"] for row in remaining] == [j2["id"]]
