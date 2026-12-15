# Graph Report - renda-simples-pipeline  (2026-12-09)

## Corpus Check
- 63 files · ~86,187 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 849 nodes · 2734 edges · 24 communities (16 shown, 8 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 139 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- web/app.js
- DynamicVisuals.tsx
- create_app
- PipelineDatabase
- bcb_client.py
- re
- phonetic_normalizer.py
- voice_engine.py
- writers.py
- test_editorial_redesign_and_geometry.py
- test_api_web.py
- main.py
- test_editorial_redesign_and_geometry.py
- _fake_get
- compilerOptions
- test_refinements_dynamic.py
- _fake_get

## God Nodes (most connected - your core abstractions)
1. `create_app()` - 88 edges
2. `PipelineDatabase` - 78 edges
3. `$` - 50 edges
4. `el()` - 49 edges
5. `RadarPost` - 26 edges
6. `generate_deliverable_draft()` - 26 edges
7. `renderCarouselEditor()` - 26 edges
8. `ReelsScript` - 25 edges
9. `_get_db()` - 25 edges
10. `classify_topic()` - 24 edges

## Surprising Connections (you probably didn't know these)
- `test_audit_fixes_and_prop_transparency()` --calls--> `_trim_words()`  [INFERRED]
  tests/test_refinements_dynamic.py → src/script/mock_writers.py
- `test_reels_script_enforces_zero_3d_and_unified_style()` --uses--> `ReelsScript`  [INFERRED]
  tests/test_reels_overhaul.py → src/script/schemas.py
- `_resolve_cli_llm()` --uses--> `PipelineDatabase`  [INFERRED]
  main.py → src/db/database.py
- `cmd_render()` --uses--> `ReelsScript`  [INFERRED]
  main.py → src/script/schemas.py
- `test_reconciled_image_and_schema_coerce_explicit_none_focal_fields()` --uses--> `MediaImageItem`  [INFERRED]
  tests/test_editorial_redesign_and_geometry.py → src/script/schemas.py

## Import Cycles
- None detected.

## Communities (24 total, 8 thin omitted)

### Community 0 - "web/app.js"
Cohesion: 0.06
Nodes (134): aiProvider(), ANALYTICAL_BODY_ARCHETYPES, apiJson(), applyBrowserTopClearance(), ARCHETYPE_LABELS, ARCHETYPE_OPTIONS, buildAiItemAdjuster(), buildArchetypeExampleSlide() (+126 more)

### Community 1 - "DynamicVisuals.tsx"
Cohesion: 0.05
Nodes (60): load_props_catalog(), _brl(), _brl_int(), _build_general_caption(), _category_step_titles(), _expand_short_headline(), _matching_news_clipping(), _mock_carousel() (+52 more)

### Community 2 - "create_app"
Cohesion: 0.07
Nodes (18): cmd_render(), ensure_default_carousel_references(), ensure_default_reels_references(), sync_legacy_seeded_references(), CooldownError, PipelineDatabase, _utc_now(), WorkflowGateError (+10 more)

### Community 3 - "PipelineDatabase"
Cohesion: 0.07
Nodes (80): react, remotion, BrandProfileLockup(), BrandSeamDivider(), BrandSignature(), EditorialFooter(), EditorialHeader(), PaperBackdrop() (+72 more)

### Community 4 - "bcb_client.py"
Cohesion: 0.08
Nodes (11): DeepSeekClient, DeepSeekConfigError, GeminiClient, GeminiConfigError, build_schema_system_prompt(), build_validation_fallback_message(), build_validation_retry_message(), is_transient_llm_error() (+3 more)

### Community 5 - "re"
Cohesion: 0.11
Nodes (33): save_pronunciation_glossary(), _attach_brief_theme(), _build_generation_brief_context(), create_app(), approve_brief(), create_brief(), create_deliverable(), create_editorial_reference() (+25 more)

### Community 6 - "phonetic_normalizer.py"
Cohesion: 0.23
Nodes (15): _apply_term_map(), currency_to_pt_words(), _decimal_suffix_words(), int_to_pt_words(), load_pronunciation_glossary(), normalize_spoken_text(), _parse_pt_number(), percent_to_pt_words() (+7 more)

### Community 7 - "voice_engine.py"
Cohesion: 0.07
Nodes (28): react-dom, @remotion/cli, @remotion/google-fonts, @remotion/renderer, @types/react, @types/react-dom, typescript, dependencies (+20 more)

### Community 8 - "writers.py"
Cohesion: 0.16
Nodes (9): _build_geometry_result(), detect_alpha_transparency(), fetch_remote_image_bytes(), infer_media_type_hint(), inspect_image_bytes(), inspect_media_file(), inspect_remote_media_url(), _is_safe_public_url() (+1 more)

### Community 9 - "test_editorial_redesign_and_geometry.py"
Cohesion: 0.16
Nodes (14): parse_media_queries(), fetch_recent_economic_headlines(), _is_relevant_finance_headline(), _is_truncated_title(), _sample_rates(), test_api_caches_live_rates_between_radar_and_brief_creation(), _count_rates(), test_broad_macro_topic_does_not_force_selic_or_cdb_simulation() (+6 more)

### Community 10 - "test_api_web.py"
Cohesion: 0.12
Nodes (12): extract_entity_queries(), _extract_og_image(), _fetch_commons_thumbnail(), _fetch_wikipedia_thumbnail(), _normalize_query_alias(), suggest_media_for_brief(), fetch_article_excerpt(), get_brief_media_suggestions() (+4 more)

### Community 11 - "main.py"
Cohesion: 0.06
Nodes (53): build_parser(), cmd_approve_brief(), cmd_approve_script(), cmd_brief(), cmd_draft(), cmd_edit_item(), cmd_list_voices(), cmd_radar_check() (+45 more)

### Community 12 - "test_editorial_redesign_and_geometry.py"
Cohesion: 0.07
Nodes (34): build_brief_system_prompt(), build_writer_system_prompt(), _extract_playbook_sections(), _format_few_shot_block(), load_brand_config(), load_carousel_models(), load_playbook_text(), load_visual_system() (+26 more)

### Community 15 - "compilerOptions"
Cohesion: 0.15
Nodes (13): ApproveBriefRequest, CreateBriefRequest, CreateDeliverableRequest, EditItemRequest, PronunciationGlossaryRequest, RefineInstructionRequest, RenderDeliverableRequest, SaveMediaAssetRequest (+5 more)

### Community 16 - "test_refinements_dynamic.py"
Cohesion: 0.25
Nodes (4): infer_simulation_from_topic(), test_audit_fixes_and_prop_transparency(), test_media_isolation_blocks_musk_jensen_nvidia_leaks(), test_topic_classification_and_brazilian_banks()

### Community 18 - "_fake_get"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, jsx, module, outDir, resolveJsonModule, skipLibCheck (+3 more)

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PipelineDatabase` connect `create_app` to `DynamicVisuals.tsx`, `bcb_client.py`, `re`, `test_editorial_redesign_and_geometry.py`, `main.py`, `test_editorial_redesign_and_geometry.py`, `compilerOptions`, `test_refinements_dynamic.py`?**
  _High betweenness centrality (0.084) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `create_app()` (e.g. with `BcbApiError` and `CooldownError`) actually correct?**
  _`create_app()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `web/app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.056247316444826105 - nodes in this community are weakly interconnected._
- **Why does `create_app()` connect `re` to `DynamicVisuals.tsx`, `create_app`, `bcb_client.py`, `phonetic_normalizer.py`, `writers.py`, `test_editorial_redesign_and_geometry.py`, `test_api_web.py`, `main.py`, `test_editorial_redesign_and_geometry.py`, `compilerOptions`, `test_refinements_dynamic.py`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `PipelineDatabase` (e.g. with `_resolve_cli_llm()` and `generate_reels_audio_and_alignment()`) actually correct?**
  _`PipelineDatabase` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `DynamicVisuals.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05292792792792793 - nodes in this community are weakly interconnected._
- **Why does `ReelsScript` connect `DynamicVisuals.tsx` to `create_app`, `re`, `phonetic_normalizer.py`, `main.py`, `compilerOptions`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._