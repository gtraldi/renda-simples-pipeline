import React from "react";
import {
  BreakingDataChartSpec,
  ClosingCTASpec,
  DominoChainSpec,
  EvidenceSpotlightSpec,
  FullBleedEditorialSpec,
  KineticContrastSpec,
  MultiImageGridSpec,
  ReelsActType,
  StressFractureSpec,
  TerminalRiskPanelSpec,
} from "../../../theme/tokens";
import { BreakingDataChart } from "./BreakingDataChart";
import { ClosingCTA } from "./ClosingCTA";
import { DominoChain } from "./DominoChain";
import { EvidenceSpotlight } from "./EvidenceSpotlight";
import { FullBleedEditorial } from "./FullBleedEditorial";
import { KineticContrast } from "./KineticContrast";
import { MultiImageGrid } from "./MultiImageGrid";
import { StressFracture } from "./StressFracture";
import { TerminalRiskPanel } from "./TerminalRiskPanel";
import { ReelsActProps, resolveActPayload, resolveSceneActType } from "./types";

export * from "./types";
export {
  BreakingDataChart,
  ClosingCTA,
  DominoChain,
  EvidenceSpotlight,
  FullBleedEditorial,
  KineticContrast,
  MultiImageGrid,
  StressFracture,
  TerminalRiskPanel,
};

/** Closed 9-act dispatcher for ReelsComposition (zero generic fallback boxes). */
export const ReelsActStage: React.FC<
  Omit<ReelsActProps, "payload"> & { actType?: ReelsActType }
> = ({ actType: explicitAct, scene, ...rest }) => {
  const actType = explicitAct || resolveSceneActType(scene);
  const payload = resolveActPayload(actType, scene);

  switch (actType) {
    case "FullBleedEditorial":
      return <FullBleedEditorial scene={scene} payload={payload as FullBleedEditorialSpec} {...rest} />;
    case "EvidenceSpotlight":
      return <EvidenceSpotlight scene={scene} payload={payload as EvidenceSpotlightSpec} {...rest} />;
    case "MultiImageGrid":
      return <MultiImageGrid scene={scene} payload={payload as MultiImageGridSpec} {...rest} />;
    case "KineticContrast":
      return <KineticContrast scene={scene} payload={payload as KineticContrastSpec} {...rest} />;
    case "DominoChain":
      return <DominoChain scene={scene} payload={payload as DominoChainSpec} {...rest} />;
    case "StressFracture":
      return <StressFracture scene={scene} payload={payload as StressFractureSpec} {...rest} />;
    case "BreakingDataChart":
      return <BreakingDataChart scene={scene} payload={payload as BreakingDataChartSpec} {...rest} />;
    case "TerminalRiskPanel":
      return <TerminalRiskPanel scene={scene} payload={payload as TerminalRiskPanelSpec} {...rest} />;
    case "ClosingCTA":
      return <ClosingCTA scene={scene} payload={payload as ClosingCTASpec} {...rest} />;
  }
};
