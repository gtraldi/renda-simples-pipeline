import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  FONT_DISPLAY,
  PALETTE,
  SPRING_EDITORIAL,
  TerminalRiskPanelSpec,
} from "../../../theme/tokens";
import { getSurfacePalette } from "../primitives";
import { ReelsActProps, useActPhases } from "./types";

const SEVERITY_COLORS = {
  danger_rose: { bg: "rgba(225, 29, 72, 0.18)", border: PALETTE.danger, fg: "#FB7185" },
  lime: { bg: "rgba(182, 242, 60, 0.18)", border: PALETTE.lime, fg: PALETTE.lime },
  neutral: { bg: "rgba(148, 163, 184, 0.14)", border: "rgba(148, 163, 184, 0.35)", fg: "#CBD5E1" },
} as const;

/** Act 8: Full-stage 9:16 financial terminal occupying 936px width and >= 700px height. */
export const TerminalRiskPanel: React.FC<ReelsActProps<TerminalRiskPanelSpec>> = ({
  scene,
  payload,
  surface,
  actionFrame,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { enter, actionP, afterP } = useActPhases(actionFrame, durationFrames);
  const tk = getSurfacePalette(surface);
  const darkCard = surface !== "paper";

  const rows = (payload.rows && payload.rows.length > 0
    ? payload.rows
    : [{ label: scene.headline, status: "ATIVO", severity: "lime" as const }]
  ).slice(0, 5);
  const title = payload.panel_title || "PAINEL DE RISCO";
  const intensity = payload.intensity_label || scene.highlight_value || "MONITORAMENTO";
  const filledSegments = Math.max(2, Math.round(10 * (0.25 + 0.75 * actionP)));
  const cursorOn = Math.floor(frame / 18) % 2 === 0;
  const hasDanger = rows.some((r) => r.severity === "danger_rose");

  return (
    <div
      style={{
        width: "100%",
        flex: 1,
        minHeight: 740,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 22,
        opacity: enter,
      }}
    >
      {/* Full-width terminal status header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingBottom: 18,
          borderBottom: `2px solid ${darkCard ? "rgba(182, 242, 60, 0.35)" : PALETTE.carbon}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span
            style={{
              width: 14,
              height: 14,
              borderRadius: 99,
              backgroundColor: hasDanger ? PALETTE.danger : PALETTE.lime,
              boxShadow: `0 0 14px ${hasDanger ? PALETTE.danger : PALETTE.lime}`,
            }}
          />
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: surface === "dark" ? PALETTE.lime : PALETTE.carbon,
            }}
          >
            {title}
          </span>
          <span
            style={{
              display: "inline-block",
              width: 12,
              height: 24,
              borderRadius: 2,
              backgroundColor: surface === "dark" ? PALETTE.lime : PALETTE.carbon,
              opacity: cursorOn ? 0.9 : 0.15,
            }}
          />
        </div>
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 17,
            fontWeight: 800,
            letterSpacing: "0.06em",
            color: tk.textMuted,
          }}
        >
          LIVE • STATUS
        </span>
      </div>

      {/* Well-spaced full-width terminal log rows (right-padded clear of SAFE_RIGHT=140) */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 18,
          paddingRight: 68,
        }}
      >
        {rows.map((row, idx) => {
          const rowEnter = spring({
            frame: Math.max(0, frame - idx * 6),
            fps,
            config: SPRING_EDITORIAL,
          });
          const sev = SEVERITY_COLORS[row.severity || "neutral"];
          const isHighlighted = actionP > 0.35 && row.severity !== "neutral";

          return (
            <div
              key={idx}
              style={{
                minHeight: 112,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 20,
                padding: "22px 26px",
                borderRadius: 18,
                backgroundColor: isHighlighted
                  ? sev.bg
                  : surface === "lime"
                    ? PALETTE.carbon
                    : tk.cardBg,
                border: `2px solid ${isHighlighted ? sev.border : tk.border}`,
                boxShadow: isHighlighted ? "0 14px 32px rgba(0, 0, 0, 0.22)" : "none",
                opacity: rowEnter,
                transform: `translateX(${((1 - rowEnter) * 24).toFixed(2)}px)`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 18, minWidth: 0 }}>
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: 20,
                    fontWeight: 800,
                    color: surface === "lime" || darkCard ? PALETTE.lime : tk.textMuted,
                  }}
                >
                  {`[${String(idx + 1).padStart(2, "0")}]`}
                </span>
                <span
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 28,
                    fontWeight: 800,
                    lineHeight: 1.2,
                    color: surface === "lime" ? PALETTE.white : tk.textPrimary,
                  }}
                >
                  {row.label}
                </span>
              </div>
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 22,
                  fontWeight: 800,
                  padding: "10px 20px",
                  borderRadius: 999,
                  backgroundColor: sev.bg,
                  border: `1.5px solid ${sev.border}`,
                  color: surface === "lime" ? sev.fg : darkCard ? sev.fg : PALETTE.carbon,
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {row.status}
              </span>
            </div>
          );
        })}
      </div>

      {/* High-impact 10-segment status risk meter */}
      <div
        style={{
          paddingTop: 18,
          paddingRight: 68,
          borderTop: `1.5px solid ${tk.border}`,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: tk.textMuted,
            }}
          >
            ÍNDICE DE ATENÇÃO
          </span>
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 34,
              fontWeight: 800,
              color: surface === "dark" ? PALETTE.lime : PALETTE.carbon,
              opacity: 0.4 + 0.6 * (afterP || actionP),
            }}
          >
            {intensity}
          </span>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {Array.from({ length: 10 }).map((_, segIdx) => {
            const active = segIdx < filledSegments;
            return (
              <div
                key={segIdx}
                style={{
                  flex: 1,
                  height: 24,
                  borderRadius: 8,
                  backgroundColor: active
                    ? segIdx >= 6 && hasDanger
                      ? PALETTE.danger
                      : surface === "lime"
                        ? PALETTE.carbon
                        : PALETTE.lime
                    : darkCard
                      ? "rgba(255,255,255,0.10)"
                      : "#CBD5E1",
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
