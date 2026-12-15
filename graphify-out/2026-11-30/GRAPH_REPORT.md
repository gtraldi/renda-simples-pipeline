# Graph Report - renda-simples-pipeline  (2026-11-30)

## Corpus Check
- 53 files · ~70,665 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 741 nodes · 2278 edges · 27 communities (15 shown, 12 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 115 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- web/app.js
- DynamicVisuals.tsx
- create_app
- PipelineDatabase
- main.py
- re
- voice_engine.py
- writers.py
- test_editorial_redesign_and_geometry.py
- media_inspector.py
- api.py
- test_refinements_dynamic.py
- GeminiClient
- compilerOptions
- package.json

## God Nodes (most connected - your core abstractions)
1. `create_app()` - 76 edges
2. `PipelineDatabase` - 74 edges
3. `el()` - 37 edges
4. `renderCarouselEditor()` - 26 edges
5. `_get_db()` - 24 edges
6. `classify_topic()` - 23 edges
7. `generate_deliverable_draft()` - 23 edges
8. `build_writer_system_prompt()` - 22 edges
9. `DeepSeekClient` - 21 edges
10. `wireEvents()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `cmd_render()` --uses--> `ReelsScript`  [INFERRED]
  main.py → src/script/schemas.py
- `test_audit_fixes_and_prop_transparency()` --calls--> `_trim_words()`  [EXTRACTED]
  tests/test_refinements_dynamic.py → src/script/writers.py
- `test_reconciled_image_and_schema_coerce_explicit_none_focal_fields()` --calls--> `_build_reconciled_image()`  [EXTRACTED]
  tests/test_editorial_redesign_and_geometry.py → src/script/writers.py
- `test_brief_cooldown_and_multi_deliverable_gates()` --uses--> `CooldownError`  [INFERRED]
  tests/test_workflow_gates.py → src/db/database.py
- `cmd_approve_brief()` --calls--> `PipelineDatabase`  [EXTRACTED]
  main.py → src/db/database.py

## Import Cycles
- None detected.

## Communities (27 total, 12 thin omitted)

### Community 0 - "web/app.js"
Cohesion: 0.06
Nodes (116): aiProvider(), ANALYTICAL_BODY_ARCHETYPES, apiJson(), appendRichText(), applyBrowserTopClearance(), ARCHETYPE_LABELS, ARCHETYPE_OPTIONS, bindHoverZoom() (+108 more)

### Community 1 - "DynamicVisuals.tsx"
Cohesion: 0.09
Nodes (60): react, remotion, AnimatedCurvedArrow(), EditorialFooter(), EditorialHeader(), PaperBackdrop(), PropArtwork(), ThreadProfileHeader() (+52 more)

### Community 2 - "create_app"
Cohesion: 0.14
Nodes (27): _attach_brief_theme(), create_app(), approve_brief(), create_brief(), create_deliverable(), create_editorial_reference(), edit_item_with_ai(), get_brief() (+19 more)

### Community 3 - "PipelineDatabase"
Cohesion: 0.08
Nodes (15): ensure_default_carousel_references(), sync_legacy_seeded_references(), CooldownError, PipelineDatabase, slugify_topic(), _utc_now(), WorkflowGateError, _build_generation_brief_context() (+7 more)

### Community 4 - "main.py"
Cohesion: 0.06
Nodes (43): build_parser(), cmd_approve_brief(), cmd_approve_script(), cmd_brief(), cmd_draft(), cmd_edit_item(), cmd_list_voices(), cmd_radar_check() (+35 more)

### Community 5 - "re"
Cohesion: 0.14
Nodes (12): _extract_og_image(), _fetch_commons_thumbnail(), _fetch_wikipedia_thumbnail(), _normalize_query_alias(), parse_media_queries(), suggest_media_for_brief(), fetch_article_excerpt(), fetch_recent_economic_headlines() (+4 more)

### Community 7 - "voice_engine.py"
Cohesion: 0.13
Nodes (22): _aggregate_elevenlabs_chars_to_words(), align_display_to_audio(), DisplayWordTiming, generate_reels_audio_and_alignment(), get_audio_duration_seconds(), list_elevenlabs_voices(), SceneTiming, SpokenWordTiming (+14 more)

### Community 8 - "writers.py"
Cohesion: 0.06
Nodes (50): load_props_catalog(), DeepSeekClient, CarouselDeck, CarouselSlide, ChartBarItem, count_words(), _ensure_cvm_disclaimer(), MediaImageItem (+42 more)

### Community 9 - "test_editorial_redesign_and_geometry.py"
Cohesion: 0.08
Nodes (34): cmd_render(), build_brief_system_prompt(), build_writer_system_prompt(), _extract_playbook_sections(), _format_few_shot_block(), load_brand_config(), load_carousel_models(), load_playbook_text() (+26 more)

### Community 10 - "media_inspector.py"
Cohesion: 0.14
Nodes (9): _build_geometry_result(), detect_alpha_transparency(), fetch_remote_image_bytes(), infer_media_type_hint(), inspect_image_bytes(), inspect_media_file(), inspect_remote_media_url(), _is_safe_public_url() (+1 more)

### Community 11 - "api.py"
Cohesion: 0.13
Nodes (15): ApproveBriefRequest, _collect_brief_attached_urls(), CreateBriefRequest, CreateDeliverableRequest, EditItemRequest, filter_media_assets_for_brief(), _list_export_files(), RefineInstructionRequest (+7 more)

### Community 12 - "test_refinements_dynamic.py"
Cohesion: 0.16
Nodes (9): extract_entity_queries(), _normalize_match_token(), classify_topic(), _has_any_term(), infer_simulation_from_topic(), _mentions_vale_company(), test_audit_fixes_and_prop_transparency(), test_media_isolation_blocks_musk_jensen_nvidia_leaks() (+1 more)

### Community 13 - "GeminiClient"
Cohesion: 0.11
Nodes (5): GeminiClient, GeminiConfigError, _strip_json_fences(), test_gemini_503_dual_model_backoff_recovers(), test_gemini_validation_retry_fallback_preserves_original_prompt()

### Community 15 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, jsx, module, outDir, resolveJsonModule, skipLibCheck (+3 more)

### Community 16 - "package.json"
Cohesion: 0.07
Nodes (28): react-dom, @remotion/cli, @remotion/google-fonts, @remotion/renderer, @types/react, @types/react-dom, typescript, dependencies (+20 more)

## Knowledge Gaps
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PipelineDatabase` connect `PipelineDatabase` to `create_app`, `main.py`, `voice_engine.py`, `writers.py`, `test_editorial_redesign_and_geometry.py`, `api.py`, `test_refinements_dynamic.py`, `GeminiClient`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `create_app()` (e.g. with `CooldownError` and `WorkflowGateError`) actually correct?**
  _`create_app()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `web/app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.058797524314765696 - nodes in this community are weakly interconnected._
- **Why does `create_app()` connect `create_app` to `PipelineDatabase`, `main.py`, `re`, `voice_engine.py`, `writers.py`, `test_editorial_redesign_and_geometry.py`, `media_inspector.py`, `api.py`, `test_refinements_dynamic.py`, `GeminiClient`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `PipelineDatabase` (e.g. with `generate_reels_audio_and_alignment()` and `DeepSeekClient`) actually correct?**
  _`PipelineDatabase` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Should `DynamicVisuals.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0909456740442656 - nodes in this community are weakly interconnected._
- **Why does `GeminiClient` connect `GeminiClient` to `api.py`, `test_editorial_redesign_and_geometry.py`, `create_app`, `PipelineDatabase`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._