# Graph Report - renda-simples-pipeline  (2026-12-14)

## Corpus Check
- 76 files · ~123,440 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 1130 nodes · 3696 edges · 48 communities (39 shown, 9 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 175 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- app.js
- writers.py
- create_app
- DynamicVisuals.tsx
- database.py
- re
- phonetic_normalizer.py
- voice_engine.py
- writers.py
- voice_engine.py
- re
- main.py
- json
- test_fluid_motion_and_orchestra.py
- ReelsComposition.tsx
- compilerOptions
- classify_topic
- $
- _fake_get
- ReelsScript
- tokens.ts
- test_reels_studio_v2.py
- el
- UnifiedHeroLayouts.tsx
- buildDynamicMediaPanel
- mock_writers.py
- ClaudeClient
- remotion_runner.py
- ReelsScene
- GenerativeMotionStage.tsx
- reels_ui.js
- CarouselDeck
- model_validator
- pathlib
- GeminiClient
- auto_hydrate_reels_media
- test_carousel_refinements.py
- schemas.py
- renderMediaBankBody
- init
- get_health_snapshot
- test_delete_deliverable_endpoint_preserves_brief_and_siblings

## God Nodes (most connected - your core abstractions)
1. `create_app()` - 111 edges
2. `PipelineDatabase` - 88 edges
3. `$` - 54 edges
4. `el()` - 54 edges
5. `ReelsScript` - 35 edges
6. `generate_deliverable_draft()` - 29 edges
7. `_get_db()` - 28 edges
8. `generate_reels_audio_and_alignment()` - 26 edges
9. `DeepSeekClient` - 26 edges
10. `RadarPost` - 26 edges

## Surprising Connections (you probably didn't know these)
- `test_audit_fixes_and_prop_transparency()` --calls--> `_trim_words()`  [INFERRED]
  tests/test_refinements_dynamic.py → src/script/mock_writers.py
- `test_reels_script_enforces_zero_3d_and_unified_style()` --uses--> `ReelsScript`  [INFERRED]
  tests/test_reels_overhaul.py → src/script/schemas.py
- `_resolve_cli_llm()` --uses--> `PipelineDatabase`  [INFERRED]
  main.py → src/db/database.py
- `cmd_render()` --uses--> `ReelsScript`  [INFERRED]
  main.py → src/script/schemas.py
- `test_audio_cache_key_changes_when_voice_pace_changes()` --calls--> `_build_reels_audio_cache_key()`  [EXTRACTED]
  tests/test_fluid_motion_and_orchestra.py → src/editor/voice_engine.py

## Import Cycles
- None detected.

## Communities (48 total, 9 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.09
Nodes (43): ANALYTICAL_BODY_ARCHETYPES, ARCHETYPE_LABELS, ARCHETYPE_OPTIONS, buildGuideContextBanner(), buildGuideDiagram45(), buildInstagramSimulatorCard(), buildLiveCaptionEditorCard(), buildMediaFitSelect() (+35 more)

### Community 1 - "writers.py"
Cohesion: 0.16
Nodes (15): DeepSeekClient, RadarPost, _build_reconciled_image(), _clean_swipe_hook(), _collect_allowed_media_map(), generate_deliverable_draft(), _reconcile_deliverable_media(), _reconcile_item_media() (+7 more)

### Community 2 - "create_app"
Cohesion: 0.06
Nodes (22): cmd_render(), ensure_default_carousel_references(), ensure_default_reels_references(), sync_legacy_seeded_references(), CooldownError, PipelineDatabase, _utc_now(), WorkflowGateError (+14 more)

### Community 3 - "DynamicVisuals.tsx"
Cohesion: 0.19
Nodes (28): EditorialFooter(), EditorialHeader(), PaperBackdrop(), ThreadProfileHeader(), clampNum(), cleanMediaCaption(), computeContainFrameSize(), CoverEditorialHero() (+20 more)

### Community 4 - "database.py"
Cohesion: 0.09
Nodes (15): ClaudeConfigError, DeepSeekConfigError, GeminiConfigError, build_schema_system_prompt(), build_validation_fallback_message(), build_validation_retry_message(), is_transient_llm_error(), strip_json_fences() (+7 more)

### Community 5 - "re"
Cohesion: 0.14
Nodes (25): infer_media_type_hint(), create_app(), create_deliverable(), create_editorial_reference(), design_reels_voice(), edit_item_with_ai(), get_brief(), get_brief_media_suggestions() (+17 more)

### Community 6 - "phonetic_normalizer.py"
Cohesion: 0.20
Nodes (17): _apply_term_map(), currency_to_pt_words(), _decimal_suffix_words(), int_to_pt_words(), load_pronunciation_glossary(), normalize_spoken_text(), _parse_pt_number(), percent_to_pt_words() (+9 more)

### Community 7 - "voice_engine.py"
Cohesion: 0.06
Nodes (35): react-dom, @remotion/cli, @remotion/google-fonts, @remotion/motion-blur, @remotion/renderer, @remotion/shapes, @remotion/transitions, @types/react (+27 more)

### Community 8 - "writers.py"
Cohesion: 0.17
Nodes (7): _build_geometry_result(), detect_alpha_transparency(), fetch_remote_image_bytes(), inspect_image_bytes(), inspect_media_file(), inspect_remote_media_url(), _is_safe_public_url()

### Community 9 - "voice_engine.py"
Cohesion: 0.07
Nodes (38): align_display_to_audio(), _align_display_words_directly(), _build_gemini_client(), _build_reels_audio_cache_key(), create_gemini_designed_voice(), detect_acoustic_pauses(), DisplayWordTiming, _estimate_weighted_word_timings() (+30 more)

### Community 10 - "re"
Cohesion: 0.11
Nodes (18): _extract_og_image(), _fetch_commons_thumbnail(), _fetch_wikipedia_thumbnail(), _find_single_web_candidate(), _is_concrete_visual_query(), _is_relevant_web_candidate(), _normalize_query_alias(), parse_media_queries() (+10 more)

### Community 11 - "main.py"
Cohesion: 0.06
Nodes (44): build_parser(), cmd_approve_brief(), cmd_approve_script(), cmd_brief(), cmd_draft(), cmd_edit_item(), cmd_list_voices(), cmd_radar_check() (+36 more)

### Community 12 - "json"
Cohesion: 0.07
Nodes (24): build_brief_system_prompt(), build_writer_system_prompt(), _extract_playbook_sections(), _format_few_shot_block(), load_brand_config(), load_carousel_models(), load_playbook_text(), load_props_catalog() (+16 more)

### Community 13 - "test_fluid_motion_and_orchestra.py"
Cohesion: 0.08
Nodes (26): audit_and_autofix_reels_payload(), _build_default_generative_canvas(), _build_fallback_beats(), _condense_beat_text(), _enforce_exponential_curve_honesty(), _extract_scene_last_word(), _hydrate_vector_visual_data(), _pick_alternate_scene_layout() (+18 more)

### Community 14 - "ReelsComposition.tsx"
Cohesion: 0.13
Nodes (42): RichText(), CameraRigLayer(), cleanMediaCaption(), FluidEditorialSurface(), normalizeWord(), resolveWordTriggerFrame(), SmartReelsMediaFrame(), SmartZeroCropImage() (+34 more)

### Community 15 - "compilerOptions"
Cohesion: 0.14
Nodes (15): ApproveBriefRequest, CreateBriefRequest, CreateDeliverableRequest, EditItemRequest, PronunciationGlossaryRequest, RefineInstructionRequest, RenderDeliverableRequest, SaveMediaAssetRequest (+7 more)

### Community 16 - "classify_topic"
Cohesion: 0.33
Nodes (5): classify_topic(), _has_any_term(), infer_simulation_from_topic(), _mentions_vale_company(), test_topic_classification_and_brazilian_banks()

### Community 17 - "$"
Cohesion: 0.18
Nodes (37): aiProvider(), apiJson(), buildAiItemAdjuster(), deriveFormat(), getReelsDeps(), goToStep(), loadEditorialReferences(), loadHistoryBriefs() (+29 more)

### Community 18 - "_fake_get"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, jsx, module, outDir, resolveJsonModule, skipLibCheck (+3 more)

### Community 19 - "ReelsScript"
Cohesion: 0.12
Nodes (8): coerce_unified_visual_style(), _ensure_cvm_disclaimer(), GenerativeBackdropShape, GenerativeConnector, GenerativeNode, MediaImageItem, ReelsScript, test_schema_focal_zoom_wide_logo_pill_and_archetype_word_limits()

### Community 20 - "tokens.ts"
Cohesion: 0.07
Nodes (33): UnifiedHeroProps, CarouselArchetype, CarouselSlideData, CarouselVisualStyle, ChartBarItem, fontFamily, GenerativeAccentRole, GenerativeBackdropShapeData (+25 more)

### Community 23 - "test_reels_studio_v2.py"
Cohesion: 0.16
Nodes (12): save_voice_profile(), clear_system_health(), update_reels_voice_profile(), clear_api_alerts(), _sample_brief(), test_api_monitor_classifies_429_and_fail_fast_voice_engine(), test_elevenlabs_removed_from_api_and_voices_annotate_cache(), test_phonetic_normalizer_multilingual_overrides_without_spaced_acronyms() (+4 more)

### Community 28 - "el"
Cohesion: 0.19
Nodes (27): buildArchetypeExampleSlide(), buildStylePreviewSlide(), shouldUseFullBleedLive(), appendRichText(), buildRichFormatBar(), el(), formatPct(), normalizeVisualStyleId() (+19 more)

### Community 29 - "UnifiedHeroLayouts.tsx"
Cohesion: 0.14
Nodes (21): react, remotion, BrandProfileLockup(), BrandSeamDivider(), BrandSignature(), GrifadoHeadline(), mediaObjectPosition(), PhotoGridFill() (+13 more)

### Community 30 - "buildDynamicMediaPanel"
Cohesion: 0.23
Nodes (22): buildDynamicMediaPanel(), attachImageToTarget(), estimateTargetAspectRatio(), evaluatePostability(), isGenericFilenameLabel(), redrawBankStrip(), redrawThumbs(), buildLiveEditorialFooter() (+14 more)

### Community 31 - "mock_writers.py"
Cohesion: 0.26
Nodes (18): _brl(), _brl_int(), _build_general_caption(), _category_step_titles(), _expand_short_headline(), _matching_news_clipping(), _mock_carousel(), _mock_general_carousel() (+10 more)

### Community 32 - "ClaudeClient"
Cohesion: 0.14
Nodes (10): OrchestratedAIClient, ClaudeClient, _attach_brief_theme(), approve_brief(), create_brief(), _get_live_rates_cached(), get_radar(), refine_brief() (+2 more)

### Community 33 - "remotion_runner.py"
Cohesion: 0.29
Nodes (11): slugify_topic(), build_carousel_preview_grid(), _localize_media_url(), make_export_dir(), render_carousel(), render_radar(), render_reels(), _resolve_staged_local_path() (+3 more)

### Community 34 - "ReelsScene"
Cohesion: 0.15
Nodes (8): ReelsScene, SpokenSegment, test_sync_safe_audio_cache_reuses_on_visual_edit_and_invalidates_on_spoken_edit(), _make_script(), test_dual_track_alignment_preserves_display_tokens(), _sample_rates(), test_media_patch_references_crud_and_ai_context_injection(), test_playbook_prompt_reads_live_markdown_and_few_shot_refs()

### Community 35 - "GenerativeMotionStage.tsx"
Cohesion: 0.38
Nodes (16): @remotion/paths, HighlightSweep(), BackdropShapesLayer(), BrandVectorGlyph(), ConcentricRippleLayout(), formatPtMetric(), FullBalanceScaleLayout(), FunnelFlowLayout() (+8 more)

### Community 36 - "reels_ui.js"
Cohesion: 0.20
Nodes (13): countWords(), ACT_LABELS, estimateDurationSeconds(), estimateSceneSeconds(), formatClock(), LAYOUT_LABELS, openVoiceLabDialog(), REELS_BGM_TRACKS (+5 more)

### Community 37 - "CarouselDeck"
Cohesion: 0.26
Nodes (9): CarouselDeck, CarouselSlide, _validate_deliverable_payload(), test_schemas_support_new_carousel_models_and_neutral_cvm(), test_schema_guardrail_and_media_type_reconciliation(), test_carousel_appends_cvm_and_enforces_bookends(), test_carousel_rejects_over_25_words_in_body(), test_radar_enforces_concise_summary_and_cvm() (+1 more)

### Community 39 - "pathlib"
Cohesion: 0.29
Nodes (4): extract_entity_queries(), _collect_brief_attached_urls(), filter_media_assets_for_brief(), list_export_files()

### Community 41 - "auto_hydrate_reels_media"
Cohesion: 0.36
Nodes (4): auto_hydrate_reels_media(), _hydrate_one(), _bank_asset_to_media_item(), _download_and_stage_media()

### Community 42 - "test_carousel_refinements.py"
Cohesion: 0.46
Nodes (5): _make_png_bytes(), test_api_meta_exports_cache_bust_and_ui_regressions(), test_media_inspector_distinguishes_transparent_logo_from_opaque_screenshot(), test_stage_media_preserves_dimensions_and_cleans_stale_slides(), fake_run_remotion()

### Community 43 - "schemas.py"
Cohesion: 0.43
Nodes (6): MotionCanvasSpec, NewsClipping, ReceiptRow, SocialQuote, StepItem, VisualBeat

### Community 44 - "renderMediaBankBody"
Cohesion: 0.43
Nodes (8): buildMediaTypeSelect(), inferUploadMediaType(), loadMediaAssets(), notifyMediaBankUpdated(), openMediaBankDialog(), renderMediaBankBody(), renderMediaBankCard(), upsertLocalMediaAsset()

### Community 45 - "init"
Cohesion: 0.50
Nodes (5): applyBrowserTopClearance(), init(), loadRadar(), observeTopbarOffset(), syncTopbarOffset()

### Community 46 - "get_health_snapshot"
Cohesion: 0.67
Nodes (3): get_meta(), get_system_health(), get_health_snapshot()

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `create_app()` connect `re` to `writers.py`, `create_app`, `database.py`, `phonetic_normalizer.py`, `writers.py`, `voice_engine.py`, `re`, `main.py`, `json`, `test_fluid_motion_and_orchestra.py`, `compilerOptions`, `classify_topic`, `ReelsScript`, `test_reels_studio_v2.py`, `ClaudeClient`, `remotion_runner.py`, `ReelsScene`, `GeminiClient`, `test_carousel_refinements.py`, `get_health_snapshot`, `test_delete_deliverable_endpoint_preserves_brief_and_siblings`?**
  _High betweenness centrality (0.093) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `create_app()` (e.g. with `BcbApiError` and `CooldownError`) actually correct?**
  _`create_app()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0919661733615222 - nodes in this community are weakly interconnected._
- **Why does `PipelineDatabase` connect `create_app` to `ClaudeClient`, `remotion_runner.py`, `writers.py`, `ReelsScene`, `database.py`, `re`, `GeminiClient`, `voice_engine.py`, `test_carousel_refinements.py`, `main.py`, `json`, `get_health_snapshot`, `compilerOptions`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Are the 10 inferred relationships involving `PipelineDatabase` (e.g. with `_resolve_cli_llm()` and `generate_reels_audio_and_alignment()`) actually correct?**
  _`PipelineDatabase` has 10 INFERRED edges - model-reasoned connections that need verification._
- **Should `create_app` be split into smaller, more focused modules?**
  _Cohesion score 0.06308473670141673 - nodes in this community are weakly interconnected._
- **Why does `test_media_patch_references_crud_and_ai_context_injection()` connect `ReelsScene` to `re`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._