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
  danger_rose: { bg: "rgba(225, 29, 72, 0.16)", border: PALETTE.danger, fg: "#FB7185" },
  lime: { bg: "rgba(182, 242, 60, 0.16)", border: PALETTE.lime, fg: PALETTE.lime },
  neutral: { bg: "rgba(148, 163, 184, 0.14)", border: "rgba(148, 163, 184, 0.35)", fg: "#CBD5E1" },
} as const;

/** Act 8: Financial terminal panel with staggered rows and qualitative status meter at actionFrame. */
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
  const filledSegments = Math.max(1, Math.round(5 * actionP));

  return (
    <div
      style={{
        width: "100%",
        backgroundColor: tk.cardBg,
        borderRadius: 24,
        padding: "26px 28px",
        border: `1.5px solid ${tk.border}`,
        boxShadow: tk.shadow,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        opacity: enter,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 10, borderBottom: `1px solid ${tk.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: PALETTE.lime }} />
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontVariantNumeric: "tabular-nums",
              fontSize: 17,
              fontWeight: 800,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: darkCard ? PALETTE.lime : PALETTE.carbon,
            }}
          >
            {title}
          </span>
        </div>
        <span style={{ fontFamily: FONT_DISPLAY, fontVariantNumeric: "tabular-nums", fontSize: 14, fontWeight: 700, color: darkCard ? PALETTE.slateLight : tk.textMuted }}>
          LIVE • BCB/MERCADO
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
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
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 14,
                padding: "14px 18px",
                borderRadius: 14,
                backgroundColor: isHighlighted ? sev.bg : darkCard ? "rgba(255,255,255,0.03)" : tk.cardSoftBg,
                border: `1.5px solid ${isHighlighted ? sev.border : tk.border}`,
                opacity: rowEnter,
                transform: `translateX(${((1 - rowEnter) * 18).toFixed(2)}px)`,
              }}
            >
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 23,
                  fontWeight: 700,
                  color: darkCard ? PALETTE.white : tk.textPrimary,
                }}
              >
                {row.label}
              </span>
              <span
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 18,
                  fontWeight: 800,
                  padding: "6px 14px",
                  borderRadius: 999,
                  backgroundColor: sev.bg,
                  border: `1px solid ${sev.border}`,
                  color: darkCard ? sev.fg : PALETTE.carbon,
                  whiteSpace: "nowrap",
                }}
              >
                {row.status}
              </span>
            </div>
          );
        })}
      </div>

      {/* Qualitative Status Intensity Bar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, paddingTop: 6 }}>
        <div style={{ display: "flex", gap: 6, flex: 1 }}>
          {[0, 1, 2, 3, 4].map((segIdx) => {
            const active = segIdx < filledSegments;
            return (
              <div
                key={segIdx}
                style={{
                  flex: 1,
                  height: 10,
                  borderRadius: 99,
                  backgroundColor: active
                    ? segIdx >= 3 && rows.some((r) => r.severity === "danger_rose")
                      ? PALETTE.danger
                      : PALETTE.lime
                    : darkCard
                      ? "rgba(255,255,255,0.10)"
                      : "#CBD5E1",
                }}
              />
            );
          })}
        </div>
        <span
          style={{
            fontFamily: FONT_DISPLAY,
            fontVariantNumeric: "tabular-nums",
            fontSize: 17,
            fontWeight: 800,
            color: darkCard ? PALETTE.lime : PALETTE.carbon,
            opacity: 0.4 + 0.6 * (afterP || actionP),
          }}
        >
          {intensity}
        </span>
      </div>
    </div>
  );
};
