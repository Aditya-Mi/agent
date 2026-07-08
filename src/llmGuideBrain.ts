import type {
  GuideBrain,
  GuideBrainContinueResult,
  GuideBrainRequest,
  GuideBrainResult,
  GuideCompletedStep
} from "./guideEngine";
import type { GuideOverlayPlacement } from "./guideOverlay";
import type { GuideSnapshotElement } from "./guideSnapshot";

export type LlmGuideSnapshotElement = Pick<
  GuideSnapshotElement,
  "id" | "tag" | "role" | "text" | "ariaLabel" | "placeholder" | "value" | "checked" | "disabled" | "visible" | "state"
>;

export type LlmGuideCompletedStep = Pick<GuideCompletedStep, "targetId" | "action" | "route">;

export type LlmGuideRequestPayload = {
  goal: string;
  currentRoute: string;
  completedSteps: LlmGuideCompletedStep[];
  snapshot: {
    currentRoute: string;
    elements: LlmGuideSnapshotElement[];
  };
};

export type LlmGuideBrainOptions = {
  endpoint?: string;
  fallbackBrain: GuideBrain;
  fetcher?: typeof fetch;
  logger?: Pick<Console, "warn">;
};

const expectedActions: Record<GuideBrainContinueResult["expectedAction"], true> = {
  click: true,
  type: true,
  select: true
};
const placements: Record<GuideOverlayPlacement, true> = {
  top: true,
  right: true,
  bottom: true,
  left: true
};

export function createLlmGuideBrain(options: LlmGuideBrainOptions): GuideBrain {
  return async (request) => {
    const endpoint = (options.endpoint ?? "").trim();

    if (endpoint.length === 0) {
      return options.fallbackBrain(request);
    }

    try {
      const fetcher = options.fetcher ?? fetch;
      const response = await fetcher(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toLlmGuideRequestPayload(request))
      });

      if (!response.ok) {
        throw new Error(`Guide LLM request failed with HTTP ${response.status}.`);
      }

      const parsed: unknown = await response.json();
      const result = validateLlmGuideResult(parsed, request);

      if (result) {
        return result;
      }

      throw new Error("Guide LLM returned invalid guide result.");
    } catch (error) {
      return warnAndFallback(options, request, error);
    }
  };
}

export function toLlmGuideRequestPayload(request: GuideBrainRequest): LlmGuideRequestPayload {
  return {
    goal: request.goal,
    currentRoute: request.currentRoute,
    completedSteps: request.completedSteps.map(({ targetId, action, route }) => ({ targetId, action, route })),
    snapshot: {
      currentRoute: request.snapshot.currentRoute,
      elements: request.snapshot.elements.map(
        ({ id, tag, role, text, ariaLabel, placeholder, value, checked, disabled, visible, state }) => ({
          id,
          tag,
          role,
          text,
          ariaLabel,
          placeholder,
          value,
          checked,
          disabled,
          visible,
          state
        })
      )
    }
  };
}

export function validateLlmGuideResult(result: unknown, request: GuideBrainRequest): GuideBrainResult | null {
  if (!isRecord(result)) {
    return null;
  }

  if (result.status === "continue") {
    if (
      !isNonEmptyString(result.targetId) ||
      !hasSnapshotTarget(request, result.targetId) ||
      !isNonEmptyString(result.instruction) ||
      !isExpectedAction(result.expectedAction)
    ) {
      return null;
    }

    if (result.placement !== undefined && !isPlacement(result.placement)) {
      return null;
    }

    if (result.value !== undefined && typeof result.value !== "string") {
      return null;
    }

    const nextStep: GuideBrainContinueResult = {
      status: "continue",
      targetId: result.targetId,
      instruction: result.instruction,
      expectedAction: result.expectedAction
    };

    if (result.placement !== undefined) {
      nextStep.placement = result.placement;
    }

    if (result.value !== undefined) {
      nextStep.value = result.value;
    }

    return nextStep;
  }

  if (result.status === "done") {
    if (!isNonEmptyString(result.message)) {
      return null;
    }

    return { status: "done", message: result.message };
  }

  if (result.status === "blocked") {
    if (!isNonEmptyString(result.reason)) {
      return null;
    }

    return { status: "blocked", reason: result.reason };
  }

  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isExpectedAction(value: unknown): value is GuideBrainContinueResult["expectedAction"] {
  return typeof value === "string" && value in expectedActions;
}

function isPlacement(value: unknown): value is GuideOverlayPlacement {
  return typeof value === "string" && value in placements;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function hasSnapshotTarget(request: GuideBrainRequest, targetId: string): boolean {
  return request.snapshot.elements.some((element) => element.id === targetId);
}

function warnAndFallback(
  options: LlmGuideBrainOptions,
  request: GuideBrainRequest,
  error: unknown
): GuideBrainResult | Promise<GuideBrainResult> {
  (options.logger ?? console).warn("Guide LLM unavailable; using scripted fallback.", error);

  return options.fallbackBrain(request);
}
