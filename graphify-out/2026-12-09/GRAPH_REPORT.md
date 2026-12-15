# Graph Report - renda-simples-pipeline  (2026-12-03)

## Corpus Check
- 66 files · ~87,408 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 2, .example 1)

## Summary
- 780 nodes · 2512 edges · 28 communities (20 shown, 8 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 139 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20

## God Nodes (most connected - your core abstractions)
1. `create_app()` - 81 edges
2. `PipelineDatabase` - 76 edges
3. `$` - 49 edges
4. `el()` - 42 edges
5. `renderCarouselEditor()` - 27 edges
6. `generate_deliverable_draft()` - 25 edges
7. `_get_db()` - 25 edges
8. `build_writer_system_prompt()` - 24 edges
9. `RadarPost` - 24 edges
10. `classify_topic()` - 24 edges

## Surprising Connections (you probably didn't know these)
- `test_audit_fixes_and_prop_transparency()` --calls--> `_trim_words()`  [INFERRED]
  tests/test_refinements_dynamic.py → src/script/mock_writers.py
- `cmd_render()` --uses--> `ReelsScript`  [INFERRED]
  main.py → src/script/schemas.py
- `test_reconciled_image_and_schema_coerce_explicit_none_focal_fields()` --uses--> `MediaImageItem`  [INFERRED]
  tests/test_editorial_redesign_and_geometry.py → src/script/schemas.py
- `test_radar_legacy_payload_backward_compatibility()` --uses--> `RadarPost`  [INFERRED]
  tests/test_radar_styles.py → src/script/schemas.py
- `test_media_isolation_blocks_musk_jensen_nvidia_leaks()` --calls--> `_build_generation_brief_context()`  [EXTRACTED]
  tests/test_refinements_dynamic.py → src/web/api.py

## Import Cycles
- None detected.

## Communities (28 total, 8 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (124): aiProvider(), ANALYTICAL_BODY_ARCHETYPES, apiJson(), applyBrowserTopClearance(), ARCHETYPE_LABELS, ARCHETYPE_OPTIONS, bindHoverZoom(), buildAiItemAdjuster() (+116 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (53): DeepSeekClient, _brl(), _brl_int(), _build_general_caption(), _category_step_titles(), _matching_news_clipping(), _mock_carousel(), _mock_general_carousel() (+45 more)

### Community 2 - "Community 2"
Cohesion: 0.07
Nodes (29): build_parser(), cmd_approve_brief(), cmd_approve_script(), cmd_brief(), cmd_draft(), cmd_edit_item(), cmd_list_voices(), cmd_radar_check() (+21 more)

### Community 3 - "Community 3"
Cohesion: 0.08
Nodes (66): react, remotion, AnimatedCurvedArrow(), EditorialFooter(), EditorialHeader(), PaperBackdrop(), PropArtwork(), ThreadProfileHeader() (+58 more)

### Community 4 - "Community 4"
Cohesion: 0.10
Nodes (10): DeepSeekConfigError, GeminiClient, GeminiConfigError, build_schema_system_prompt(), build_validation_fallback_message(), build_validation_retry_message(), is_transient_llm_error(), strip_json_fences() (+2 more)

### Community 5 - "Community 5"
Cohesion: 0.12
Nodes (31): _attach_brief_theme(), _build_generation_brief_context(), create_app(), approve_brief(), create_brief(), create_deliverable(), create_editorial_reference(), edit_item_with_ai() (+23 more)

### Community 6 - "Community 6"
Cohesion: 0.13
Nodes (23): _aggregate_elevenlabs_chars_to_words(), align_display_to_audio(), DisplayWordTiming, generate_reels_audio_and_alignment(), get_audio_duration_seconds(), list_elevenlabs_voices(), _normalize_match_token(), SceneTiming (+15 more)

### Community 7 - "Community 7"
Cohesion: 0.07
Nodes (28): react-dom, @remotion/cli, @remotion/google-fonts, @remotion/renderer, @types/react, @types/react-dom, typescript, dependencies (+20 more)

### Community 8 - "Community 8"
Cohesion: 0.13
Nodes (9): _build_geometry_result(), detect_alpha_transparency(), fetch_remote_image_bytes(), infer_media_type_hint(), inspect_image_bytes(), inspect_media_file(), inspect_remote_media_url(), _is_safe_public_url() (+1 more)

### Community 9 - "Community 9"
Cohesion: 0.13
Nodes (15): parse_media_queries(), fetch_recent_economic_headlines(), _is_relevant_finance_headline(), _is_truncated_title(), _sample_rates(), test_api_caches_live_rates_between_radar_and_brief_creation(), _count_rates(), test_broad_macro_topic_does_not_force_selic_or_cdb_simulation() (+7 more)

### Community 10 - "Community 10"
Cohesion: 0.13
Nodes (11): extract_entity_queries(), _extract_og_image(), _fetch_commons_thumbnail(), _fetch_wikipedia_thumbnail(), _normalize_query_alias(), suggest_media_for_brief(), fetch_article_excerpt(), search_public_media() (+3 more)

### Community 11 - "Community 11"
Cohesion: 0.17
Nodes (11): BcbApiError, BcbRates, _compound_monthly(), fetch_live_rates(), _fetch_sgs_latest(), get_ir_rate(), simulate_allocation(), test_bcb_fails_explicitly_without_fallback() (+3 more)

### Community 12 - "Community 12"
Cohesion: 0.24
Nodes (11): build_brief_system_prompt(), build_writer_system_prompt(), _extract_playbook_sections(), _format_few_shot_block(), load_brand_config(), load_carousel_models(), load_playbook_text(), load_props_catalog() (+3 more)

### Community 13 - "Community 13"
Cohesion: 0.13
Nodes (8): _build_reconciled_image(), _DummyOut, _make_png_bytes(), test_deepseek_503_backoff_fences_schema_injection_and_validation_retry(), test_media_assets_legacy_migration_and_geometry_backfill(), test_reconciled_image_and_schema_coerce_explicit_none_focal_fields(), test_remote_media_ssrf_cap_and_remotion_timeout(), test_upload_persists_real_media_geometry_and_has_alpha()

### Community 14 - "Community 14"
Cohesion: 0.30
Nodes (11): build_carousel_preview_grid(), _localize_media_url(), make_export_dir(), render_carousel(), render_radar(), render_reels(), _resolve_staged_local_path(), _run_remotion_job() (+3 more)

### Community 15 - "Community 15"
Cohesion: 0.16
Nodes (11): ApproveBriefRequest, CreateBriefRequest, CreateDeliverableRequest, EditItemRequest, RefineInstructionRequest, RenderDeliverableRequest, SaveMediaAssetRequest, SaveReferenceRequest (+3 more)

### Community 16 - "Community 16"
Cohesion: 0.18
Nodes (7): classify_topic(), _has_any_term(), infer_simulation_from_topic(), _mentions_vale_company(), test_audit_fixes_and_prop_transparency(), test_media_isolation_blocks_musk_jensen_nvidia_leaks(), test_topic_classification_and_brazilian_banks()

### Community 17 - "Community 17"
Cohesion: 0.28
Nodes (7): _build_deterministic_mock_brief(), enrich_brief(), refine_brief_proposal(), BriefAngle, BriefProposal, test_dynamic_media_upload_suggestions_and_schema_attachment(), chat_json()

### Community 18 - "Community 18"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, jsx, module, outDir, resolveJsonModule, skipLibCheck (+3 more)

### Community 19 - "Community 19"
Cohesion: 0.39
Nodes (6): _make_png_bytes(), test_api_meta_exports_cache_bust_and_ui_regressions(), test_media_inspector_distinguishes_transparent_logo_from_opaque_screenshot(), test_schemas_support_new_carousel_models_and_neutral_cvm(), test_stage_media_preserves_dimensions_and_cleans_stale_slides(), fake_run_remotion()

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PipelineDatabase` connect `Community 2` to `Community 1`, `Community 4`, `Community 5`, `Community 6`, `Community 8`, `Community 9`, `Community 13`, `Community 14`, `Community 15`, `Community 16`, `Community 19`, `Community 20`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `create_app()` (e.g. with `BcbApiError` and `CooldownError`) actually correct?**
  _`create_app()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06222222222222222 - nodes in this community are weakly interconnected._
- **Why does `create_app()` connect `Community 5` to `Community 1`, `Community 2`, `Community 4`, `Community 6`, `Community 8`, `Community 9`, `Community 10`, `Community 11`, `Community 12`, `Community 13`, `Community 14`, `Community 15`, `Community 16`, `Community 17`, `Community 19`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `PipelineDatabase` (e.g. with `_resolve_cli_llm()` and `generate_reels_audio_and_alignment()`) actually correct?**
  _`PipelineDatabase` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05730777159348588 - nodes in this community are weakly interconnected._
- **Why does `GeminiClient` connect `Community 4` to `Community 2`, `Community 5`, `Community 12`, `Community 13`, `Community 15`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._