import type { GuideSnapshot } from "./guideSnapshot";
import type { GuideOverlayPlacement, GuideOverlayStep } from "./guideOverlay";

export type GuideExpectedAction = "click" | "type" | "select";

export type GuideBrainRequest = {
  goal: string;
  currentRoute: string;
  completedSteps: GuideCompletedStep[];
  snapshot: GuideSnapshot;
};

export type GuideBrainContinueResult = {
  status: "continue";
  targetId: string;
  instruction: string;
  expectedAction: GuideExpectedAction;
  placement?: GuideOverlayPlacement;
  value?: string;
};

export type GuideBrainDoneResult = {
  status: "done";
  message: string;
};

export type GuideBrainBlockedResult = {
  status: "blocked";
  reason: string;
};

export type GuideBrainResult = GuideBrainContinueResult | GuideBrainDoneResult | GuideBrainBlockedResult;

export type GuideBrain = (request: GuideBrainRequest) => GuideBrainResult | Promise<GuideBrainResult>;

export type GuideCompletedStep = {
  targetId: string;
  action: GuideExpectedAction;
  route: string;
  completedAt: string;
};

export type GuideSessionStatus = "idle" | "thinking" | "guiding" | "transitioning" | "done" | "blocked" | "error";

export type GuideMode = "coach" | "autopilot";

export type GuideSessionState = {
  status: GuideSessionStatus;
  mode: GuideMode;
  goal: string;
  currentStep: GuideBrainContinueResult | null;
  completedSteps: GuideCompletedStep[];
  message: string;
  error: string;
  lastSnapshot: GuideSnapshot | null;
};

export const guideSettleDelayMs = 450;

export function createInitialGuideState(): GuideSessionState {
  return {
    status: "idle",
    mode: "coach",
    goal: "",
    currentStep: null,
    completedSteps: [],
    message: "",
    error: "",
    lastSnapshot: null,
  };
}

export function normalizeGoal(goal: string): string {
  return goal.trim().replace(/\s+/g, " ");
}

export function resultToOverlayStep(result: GuideBrainContinueResult): GuideOverlayStep {
  return {
    targetId: result.targetId,
    instruction: result.instruction,
    placement: result.placement,
  };
}

export function unavailableGuideBrain(_request: GuideBrainRequest): GuideBrainResult {
  return { status: "blocked", reason: "No guide brain is configured yet." };
}
