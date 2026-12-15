from __future__ import annotations

from pathlib import Path

import pytest

from src.db.database import CooldownError, PipelineDatabase, WorkflowGateError


def _dummy_brief_args():
    return dict(
        topic="Poupança vs CDB",
        principal_amount=10000.0,
        months=12,
        bcb_snapshot={"selic_meta": 14.75},
        math_snapshot={"cdb": {"net_total": 11200}},
        proposal={"core_thesis": "Teste", "angles": [{"index": 1, "title": "A1"}]},
    )


def test_brief_cooldown_and_multi_deliverable_gates(tmp_path: Path) -> None:
    db = PipelineDatabase(tmp_path / "test.db")
    brief_id = db.create_brief(**_dummy_brief_args())

    # 7-day cooldown blocks duplicate topic unless force=True
    with pytest.raises(CooldownError):
        db.create_brief(**_dummy_brief_args())

    # Gate 1: Cannot create deliverable while brief is DRAFT
    with pytest.raises(WorkflowGateError):
        db.create_deliverable(brief_id, "carrossel", {"slides": []})

    db.approve_brief(brief_id, angle=1)

    # 1 approved brief can spawn multiple deliverables (carrossel + reels)
    d_car = db.create_deliverable(brief_id, "carrossel", {"slides": []})
    d_reel = db.create_deliverable(brief_id, "reels", {"scenes": []})

    # Gate 2: Cannot render or run TTS before SCRIPT_APPROVED
    with pytest.raises(WorkflowGateError):
        db.assert_ready_to_render(d_car)

    db.approve_deliverable_script(d_car)
    db.approve_deliverable_script(d_reel)

    # Carrossel can NEVER invoke save_reels_audio_alignment
    with pytest.raises(WorkflowGateError):
        db.save_reels_audio_alignment(d_car, "edge", "audio.mp3", {})

    db.mark_deliverable_rendered(d_car, "exports/carrossel")
    assert db.get_deliverable(d_car)["status"] == "RENDERED"


def test_database_uses_wal_and_rolls_back_on_error(tmp_path: Path) -> None:
    import pytest

    db = PipelineDatabase(tmp_path / "wal_test.db")
    with db._connect() as conn:
        mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
    assert str(mode).lower() == "wal"

    with pytest.raises(RuntimeError):
        with db._connect() as conn:
            conn.execute(
                "INSERT INTO topic_history (topic, topic_slug, created_at) VALUES (?, ?, ?)",
                ("Teste Rollback", "teste-rollback", "2026-11-30T00:00:00Z"),
            )
            raise RuntimeError("boom")

    with db._connect() as conn:
        count = conn.execute("SELECT COUNT(*) FROM topic_history").fetchone()[0]
    assert count == 0


