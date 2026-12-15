from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

from src.data.bcb_client import fetch_focus_expectations, fetch_live_rates, simulate_allocation
from src.data.news_radar import fetch_recent_economic_headlines
from src.db.database import PipelineDatabase
from src.editor.voice_engine import generate_reels_audio_and_alignment, list_curated_gemini_ptbr_voices
from src.render.remotion_runner import make_export_dir, render_carousel, render_radar, render_reels
from src.script.brief_enricher import enrich_brief
from src.script.deepseek_client import DeepSeekClient
from src.script.gemini_client import GeminiClient
from src.script.schemas import count_words
from src.script.writers import generate_deliverable_draft, regenerate_single_item


load_dotenv(override=True)


def _use_mock_llm(args: argparse.Namespace) -> bool:
    return bool(getattr(args, "mock_llm", False)) or os.getenv("ENABLE_MEDIA_MOCK", "false").lower() == "true"


def _resolve_cli_llm(args: argparse.Namespace, db: PipelineDatabase):
    prov = getattr(args, "provider", "auto") or "auto"
    if prov == "gemini":
        return GeminiClient(db=db)
    if prov == "deepseek":
        return DeepSeekClient(db=db)
    if GeminiClient().is_configured() and not DeepSeekClient().is_configured():
        return GeminiClient(db=db)
    return DeepSeekClient(db=db)


def cmd_radar_check(_args: argparse.Namespace) -> None:
    rates = fetch_live_rates()
    focus = fetch_focus_expectations()
    news = fetch_recent_economic_headlines(limit_per_feed=3)

    print("\n=== TAXAS OFICIAIS AO VIVO (BCB SGS) ===")
    print(f"Selic Meta (432):       {rates.selic_meta:.2f}% a.a.  (ref {rates.reference_dates['selic']})")
    print(f"CDI Anualizado (4389):  {rates.cdi_annual:.2f}% a.a.  (ref {rates.reference_dates['cdi']})")
    print(f"IPCA 12m (13522):       {rates.ipca_12m:.2f}%      (ref {rates.reference_dates['ipca12m']})")
    print(f"Poupança Mensal (195):  {rates.poupanca_month:.4f}% a.m. (~{rates.poupanca_annual_equiv:.2f}% a.a.)")
    print(f"Juro Real CDI / IPCA:   +{rates.real_rate_cdi:.2f}% a.a.")

    if focus:
        print("\n=== BOLETIM FOCUS (TOP RECENTES) ===")
        for item in focus[:4]:
            print(f"- {item['indicador']} ({item['ano_referencia']}): {item['mediana']} [pub {item['data']}]")

    if news:
        print("\n=== MANCHETES ECONÔMICAS RECENTES ===")
        for idx, h in enumerate(news, start=1):
            print(f"{idx}. [{h['source']}] {h['title']}")


def cmd_brief(args: argparse.Namespace) -> None:
    db = PipelineDatabase()
    rates = fetch_live_rates()
    math_snap = simulate_allocation(
        rates,
        principal=args.amount,
        monthly=args.monthly,
        months=args.months,
    )
    news = fetch_recent_economic_headlines(limit_per_feed=2)
    llm_client = _resolve_cli_llm(args, db)
    mock_llm = _use_mock_llm(args)

    proposal = enrich_brief(
        topic=args.topic,
        rates=rates,
        math_snapshot=math_snap,
        news_context=news,
        deepseek=llm_client,
        mock_llm=mock_llm,
    )

    cooldown_days = int(os.getenv("TOPIC_COOLDOWN_DAYS", "7"))
    brief_id = db.create_brief(
        topic=args.topic,
        principal_amount=args.amount,
        months=args.months,
        bcb_snapshot=rates.to_dict(),
        math_snapshot=math_snap,
        proposal=proposal.model_dump(),
        news_context=news,
        cooldown_days=cooldown_days,
        force=args.force,
    )

    print(f"\n[OK] Brief #{brief_id} criado em status DRAFT (Gate 1 aguardando aprovação)")
    print(f"Tese: {proposal.core_thesis}")
    print(f"Formatos sugeridos: {', '.join(proposal.recommended_formats)}")
    print("\n--- Ângulos Propostos ---")
    for ang in proposal.angles:
        print(f"  [{ang.index}] {ang.title} (foco: {ang.recommended_primary_format})")
        print(f"      Gancho: {ang.hook}")
    print(f"\nPróximo passo -> .venv/bin/python main.py approve-brief --brief-id {brief_id} --angle 1")


def cmd_approve_brief(args: argparse.Namespace) -> None:
    db = PipelineDatabase()
    brief = db.approve_brief(args.brief_id, angle=args.angle, notes=args.notes)
    print(f"[OK] Gate 1 liberado: Brief #{brief['id']} -> status {brief['status']} (ângulo #{args.angle})")
    print(
        f"Próximo passo -> .venv/bin/python main.py draft --brief-id {brief['id']} --format carrossel|radar|reels"
    )


def _print_deliverable_preview(deliv_id: int, fmt: str, payload: dict) -> None:
    print(f"\n[OK] Deliverable #{deliv_id} ({fmt}) em SCRIPT_DRAFT (Gate 2 aguardando aprovação)")
    if fmt == "carrossel":
        for sl in payload["slides"]:
            wc = count_words(sl["body_text"])
            print(
                f"  Lâmina {sl['index']} [{sl['archetype']}] ({wc}/25 palavras) "
                f"prop={sl.get('prop_id')}: {sl['headline']}"
            )
            print(f"    -> {sl['body_text']}")
    elif fmt == "radar":
        print(f"  Manchete: {payload['headline']}")
        print(f"  Destaque: {payload['hero_number']} ({payload['hero_label']})")
    elif fmt == "reels":
        for sc in payload["scenes"]:
            disp = " ".join(seg["display_text"] for seg in sc["spoken_segments"])
            spok = " ".join(seg["spoken_text"] for seg in sc["spoken_segments"])
            print(f"  Cena {sc['index']} [{sc['visual_component']}] prop={sc.get('prop_id')}: {sc['headline']}")
            print(f"    Tela: {disp}")
            print(f"    Voz : {spok}")
    print(f"\nPróximo passo -> .venv/bin/python main.py approve-script --deliverable-id {deliv_id}")


def cmd_draft(args: argparse.Namespace) -> None:
    db = PipelineDatabase()
    brief = db.get_brief(args.brief_id)
    llm_client = _resolve_cli_llm(args, db)
    draft_model = generate_deliverable_draft(
        brief=brief,
        fmt=args.format,
        deepseek=llm_client,
        mock_llm=_use_mock_llm(args),
    )
    payload = draft_model.model_dump()
    deliv_id = db.create_deliverable(brief_id=brief["id"], fmt=args.format, payload=payload)
    _print_deliverable_preview(deliv_id, args.format, payload)


def cmd_edit_item(args: argparse.Namespace) -> None:
    db = PipelineDatabase()
    deliv = db.get_deliverable(args.deliverable_id)
    brief = db.get_brief(deliv["brief_id"])
    llm_client = _resolve_cli_llm(args, db)
    updated_payload = regenerate_single_item(
        brief=brief,
        deliverable=deliv,
        item_index=args.index,
        instruction=args.instruction,
        deepseek=llm_client,
    )
    db.update_deliverable_payload(args.deliverable_id, updated_payload)
    print(f"[OK] Item #{args.index} do Deliverable #{args.deliverable_id} atualizado.")
    _print_deliverable_preview(args.deliverable_id, deliv["format"], updated_payload)


def cmd_approve_script(args: argparse.Namespace) -> None:
    db = PipelineDatabase()
    deliv = db.approve_deliverable_script(args.deliverable_id)
    print(f"[OK] Gate 2 liberado: Deliverable #{deliv['id']} ({deliv['format']}) -> {deliv['status']}")
    print(f"Próximo passo -> .venv/bin/python main.py render --deliverable-id {deliv['id']}")


def cmd_render(args: argparse.Namespace) -> None:
    db = PipelineDatabase()
    deliv = db.assert_ready_to_render(args.deliverable_id)
    brief = db.get_brief(deliv["brief_id"])
    fmt = deliv["format"]

    if fmt == "carrossel":
        out_dir = render_carousel(deliv, topic=brief["topic"])
    elif fmt == "radar":
        out_dir = render_radar(deliv, topic=brief["topic"])
    elif fmt == "reels":
        from src.script.schemas import ReelsScript

        script_obj = ReelsScript.model_validate(deliv["payload"])
        out_dir = make_export_dir(brief["topic"], "reels", deliv["id"])
        provider = args.tts or os.getenv("DEFAULT_TTS_PROVIDER", "edge")
        audio_path, alignment = generate_reels_audio_and_alignment(
            script=script_obj,
            out_dir=out_dir,
            provider=provider,
            voice_id=args.voice_id,
            db=db,
            brief_id=brief["id"],
            deliverable_id=deliv["id"],
        )
        db.save_reels_audio_alignment(
            deliverable_id=deliv["id"],
            voice_provider=provider,
            audio_path=str(audio_path),
            aligned_words=alignment,
        )
        render_reels(
            deliverable=deliv,
            topic=brief["topic"],
            audio_path=audio_path,
            alignment=alignment,
            out_dir=out_dir,
            show_safe_zone=args.safe_zone,
        )
    else:
        raise ValueError(f"Formato inválido: {fmt}")

    db.mark_deliverable_rendered(deliv["id"], str(out_dir))
    print(f"\n[OK] Renderização concluída -> {out_dir}")


def cmd_list_voices(_args: argparse.Namespace) -> None:
    catalog = list_curated_gemini_ptbr_voices()
    voices = catalog.get("ptbr_voices", [])
    print(f"\n=== VOZES NATIVAS PT-BR GEMINI 3.8 ({len(voices)}) ===")
    for v in voices:
        print(f"- {v['display_name']} | voice_id={v['id']} | {v.get('gender')} ({v.get('language_code')})")


def cmd_status(_args: argparse.Namespace) -> None:
    db = PipelineDatabase()
    deliverables = db.list_deliverables()
    print(f"\n=== DELIVERABLES ({len(deliverables)}) ===")
    for d in deliverables:
        print(
            f"Deliverable #{d['id']} | Brief #{d['brief_id']} | {d['format']:9s} | "
            f"{d['status']:15s} | {d.get('export_dir') or '-'}"
        )


def cmd_ui(args: argparse.Namespace) -> None:
    import threading
    import webbrowser

    import uvicorn

    url = f"http://{args.host}:{args.port}"
    print(f"\n[OK] Renda Simples Studio disponível em: {url}")
    if args.open:
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    uvicorn.run("src.web.api:app", host=args.host, port=args.port, reload=False)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Renda Simples Content Engine CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("radar-check", help="Consulta taxas ao vivo do BCB e manchetes econômicas")

    p_brief = sub.add_parser("brief", help="Cria Brief enriquecido com BCB + DeepSeek (Gate 1)")
    p_brief.add_argument("--topic", required=True, help="Tema ou notícia base")
    p_brief.add_argument("--amount", type=float, default=10000.0, help="Aporte inicial em R$")
    p_brief.add_argument("--monthly", type=float, default=0.0, help="Aporte mensal opcional em R$")
    p_brief.add_argument("--months", type=int, default=12, help="Prazo em meses")
    p_brief.add_argument("--force", action="store_true", help="Ignora cooldown de 7 dias")
    p_brief.add_argument("--mock-llm", action="store_true", help="Gera brief determinístico sem chamar IA")
    p_brief.add_argument("--provider", choices=["auto", "gemini", "deepseek"], default="auto")

    p_app_b = sub.add_parser("approve-brief", help="Aprova um dos 3 ângulos do Brief")
    p_app_b.add_argument("--brief-id", type=int, required=True)
    p_app_b.add_argument("--angle", type=int, default=1, choices=[1, 2, 3])
    p_app_b.add_argument("--notes", default=None)

    p_draft = sub.add_parser("draft", help="Gera roteiro para carrossel, radar ou reels")
    p_draft.add_argument("--brief-id", type=int, required=True)
    p_draft.add_argument("--format", required=True, choices=["carrossel", "radar", "reels"])
    p_draft.add_argument("--mock-llm", action="store_true", help="Gera roteiro estruturado usando dados reais sem chamar IA")
    p_draft.add_argument("--provider", choices=["auto", "gemini", "deepseek"], default="auto")

    p_edit = sub.add_parser("edit-item", help="Edita 1 única lâmina (carrossel) ou cena (reels)")
    p_edit.add_argument("--deliverable-id", type=int, required=True)
    p_edit.add_argument("--index", type=int, required=True)
    p_edit.add_argument("--instruction", required=True)
    p_edit.add_argument("--provider", choices=["auto", "gemini", "deepseek"], default="auto")

    p_app_s = sub.add_parser("approve-script", help="Aprova roteiro final (Gate 2)")
    p_app_s.add_argument("--deliverable-id", type=int, required=True)

    p_render = sub.add_parser("render", help="Renderiza entregável aprovado via Remotion")
    p_render.add_argument("--deliverable-id", type=int, required=True)
    p_render.add_argument("--tts", choices=["gemini", "edge"], default=None)
    p_render.add_argument("--voice-id", default=None)
    p_render.add_argument("--safe-zone", action="store_true", help="Sobrepõe máscara de Zona Segura no Reels")

    sub.add_parser("list-voices", help="Lista vozes nativas PT-BR disponíveis no Gemini 3.8 TTS")
    sub.add_parser("status", help="Mostra resumo dos entregáveis no SQLite")

    p_ui = sub.add_parser("ui", help="Inicia a interface Web do Studio (sem terminal)")
    p_ui.add_argument("--host", default="127.0.0.1")
    p_ui.add_argument("--port", type=int, default=8000)
    p_ui.add_argument("--open", action="store_true", help="Abre o navegador automaticamente")
    return parser


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    handlers = {
        "radar-check": cmd_radar_check,
        "brief": cmd_brief,
        "approve-brief": cmd_approve_brief,
        "draft": cmd_draft,
        "edit-item": cmd_edit_item,
        "approve-script": cmd_approve_script,
        "render": cmd_render,
        "list-voices": cmd_list_voices,
        "status": cmd_status,
        "ui": cmd_ui,
    }
    try:
        handlers[args.command](args)
    except Exception as exc:  # noqa: BLE001
        print(f"[ERRO] {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
