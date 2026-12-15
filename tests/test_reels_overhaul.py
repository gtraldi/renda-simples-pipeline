from __future__ import annotations

from pathlib import Path

from src.brand.seed_references import DEFAULT_REELS_REFERENCES, ensure_default_reels_references
from src.db.database import PipelineDatabase
from src.script.phonetic_normalizer import load_pronunciation_glossary, normalize_spoken_text
from src.script.schemas import ReelsScript


def test_phonetic_normalizer_multilingual_vs_monolingual() -> None:
    sample = "Jensen Huang deixou a Nvidia e o CDB 100% CDI rende acima do IPCA+..."
    multi = normalize_spoken_text(sample, multilingual_native=True)
    mono = normalize_spoken_text(sample, multilingual_native=False)

    assert "..." not in multi
    # Multilingual preserves natural acronyms & English spelling and applies surgical multilingual_overrides
    assert "CDB" in multi
    assert "cê dê bê" not in multi
    assert "IPCA mais" in multi
    assert "Jensen Huang" in multi
    assert "Nvidia" in multi

    # Monolingual applies full PT-BR phonetic overrides from glossary
    assert "cê dê bê" in mono
    assert "í pê cê á mais" in mono
    assert "Djênsen Ruâng" in mono
    assert "Ên-vídia" in mono


def test_pronunciation_glossary_loads_expected_sections() -> None:
    glossary = load_pronunciation_glossary()
    assert "IPCA+" in glossary["multilingual_overrides"]
    assert "CDB" in glossary["pt_br_acronyms"]
    assert "Jensen Huang" in glossary["english_terms_phonetic_pt"]
    assert "Nvidia" in glossary["english_terms_phonetic_pt"]


def test_reels_script_enforces_zero_3d_and_unified_style() -> None:
    ref_payload = dict(DEFAULT_REELS_REFERENCES[0]["payload"])
    # Attempt to inject a 3D prop on scene 1 — schema must strip it to None
    ref_payload["scenes"] = [dict(s) for s in ref_payload["scenes"]]
    ref_payload["scenes"][0] = {**ref_payload["scenes"][0], "prop_id": "prop_globe_macro"}

    parsed = ReelsScript.model_validate(ref_payload)
    assert parsed.visual_style == "editorial_grifado"
    assert parsed.bgm_track == "editorial_pulse"
    assert all(sc.prop_id is None for sc in parsed.scenes)


def test_seed_default_reels_references_idempotent(tmp_path: Path) -> None:
    db = PipelineDatabase(db_path=tmp_path / "test.db")
    inserted_first = ensure_default_reels_references(db)
    inserted_second = ensure_default_reels_references(db)
    assert inserted_first == len(DEFAULT_REELS_REFERENCES)
    assert inserted_second == 0
    stored = db.list_editorial_references(fmt="reels", limit=10)
    assert len(stored) == len(DEFAULT_REELS_REFERENCES)
