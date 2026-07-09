import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createInitialGuideState,
  guideSettleDelayMs,
  normalizeGoal,
  resultToOverlayStep,
} from "./guideEngine";
import type {
  GuideBrain,
  GuideBrainContinueResult,
  GuideBrainRequest,
  GuideBrainResult,
  GuideCompletedStep,
  GuideExpectedAction,
  GuideMode,
  GuideSessionState,
} from "./guideEngine";
import { findGuideTarget } from "./guideOverlay";
import type { GuideOverlayStep } from "./guideOverlay";
import { collectGuideSnapshot } from "./guideSnapshot";
import type { GuideSnapshot } from "./guideSnapshot";

const emptyGoalError = "Enter a goal to start the guide.";
const defaultBrainError = "Guide brain failed.";

export function useGuideEngine(options: {
  requestNextStep: GuideBrain;
  settleDelayMs?: number;
}): {
  state: GuideSessionState;
  overlayStep: GuideOverlayStep | null;
  start: (goal: string, mode?: GuideMode) => void;
  stop: () => void;
  completeCurrentStep: (action?: GuideExpectedAction) => void;
  handleMissingTarget: (targetId: string) => void;
} {
  const [state, setState] = useState<GuideSessionState>(() => createInitialGuideState());
  const stateRef = useRef(state);
  const requestIdRef = useRef(0);
  const modeRef = useRef<GuideMode>("coach");
  const settleTimerRef = useRef<number | null>(null);
  const requestNextStep = options.requestNextStep;
  const settleDelayMs = options.settleDelayMs ?? guideSettleDelayMs;

  const commitState = useCallback((nextState: GuideSessionState) => {
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const applyBrainResult = useCallback(
    (requestId: number, goal: string, completedSteps: GuideCompletedStep[], snapshot: GuideSnapshot, result: GuideBrainResult) => {
      if (requestId !== requestIdRef.current) {
        return;
      }

      if (result.status === "continue") {
        if (findGuideTarget(result.targetId) === null) {
          commitState({
            status: "blocked",
            mode: modeRef.current,
            goal,
            currentStep: null,
            completedSteps,
            message: `Guide target not found: ${result.targetId}`,
            error: "",
            lastSnapshot: snapshot,
          });
          return;
        }

        commitState({
          status: "guiding",
          mode: modeRef.current,
          goal,
          currentStep: result,
          completedSteps,
          message: "",
          error: "",
          lastSnapshot: snapshot,
        });
        return;
      }

      if (result.status === "done") {
        commitState({
          status: "done",
          mode: modeRef.current,
          goal,
          currentStep: null,
          completedSteps,
          message: result.message,
          error: "",
          lastSnapshot: snapshot,
        });
        return;
      }

      commitState({
        status: "blocked",
        mode: modeRef.current,
        goal,
        currentStep: null,
        completedSteps,
        message: result.reason,
        error: "",
        lastSnapshot: snapshot,
      });
    },
    [commitState],
  );

  const requestStep = useCallback(
    async (requestId: number, request: GuideBrainRequest) => {
      try {
        const result = await requestNextStep(request);
        applyBrainResult(requestId, request.goal, request.completedSteps, request.snapshot, result);
      } catch (error) {
        if (requestId !== requestIdRef.current) {
          return;
        }

        commitState({
          status: "error",
          mode: modeRef.current,
          goal: request.goal,
          currentStep: null,
          completedSteps: request.completedSteps,
          message: "",
          error: error instanceof Error && error.message.length > 0 ? error.message : defaultBrainError,
          lastSnapshot: request.snapshot,
        });
      }
    },
    [applyBrainResult, commitState, requestNextStep],
  );

  const start = useCallback(
    (goal: string, mode: GuideMode = "coach") => {
      const normalizedGoal = normalizeGoal(goal);
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      modeRef.current = mode;
      clearSettleTimer();

      if (normalizedGoal.length === 0) {
        commitState({
          ...createInitialGuideState(),
          status: "error",
          error: emptyGoalError,
        });
        return;
      }

      const snapshot = collectGuideSnapshot();
      commitState({
        status: "thinking",
        mode,
        goal: normalizedGoal,
        currentStep: null,
        completedSteps: [],
        message: "",
        error: "",
        lastSnapshot: snapshot,
      });

      void requestStep(requestId, {
        goal: normalizedGoal,
        currentRoute: snapshot.currentRoute,
        completedSteps: [],
        snapshot,
      });
    },
    [clearSettleTimer, commitState, requestStep],
  );

  const stop = useCallback(() => {
    requestIdRef.current += 1;
    modeRef.current = "coach";
    clearSettleTimer();
    commitState(createInitialGuideState());
  }, [clearSettleTimer, commitState]);

  const completeCurrentStep = useCallback(
    (action: GuideExpectedAction = "click") => {
      const currentState = stateRef.current;
      const currentStep: GuideBrainContinueResult | null = currentState.currentStep;

      if (currentStep === null) {
        return;
      }

      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      clearSettleTimer();

      const completedSteps = [
        ...currentState.completedSteps,
        {
          targetId: currentStep.targetId,
          action,
          route: window.location.pathname,
          completedAt: new Date().toISOString(),
        },
      ];

      commitState({
        ...currentState,
        status: "transitioning",
        currentStep: null,
        completedSteps,
        message: "",
        error: "",
      });

      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;

        if (requestId !== requestIdRef.current) {
          return;
        }

        const snapshot = collectGuideSnapshot();
        const goal = stateRef.current.goal;
        commitState({
          ...stateRef.current,
          status: "thinking",
          lastSnapshot: snapshot,
        });

        void requestStep(requestId, {
          goal,
          currentRoute: snapshot.currentRoute,
          completedSteps,
          snapshot,
        });
      }, settleDelayMs);
    },
    [clearSettleTimer, commitState, requestStep, settleDelayMs],
  );

  const handleMissingTarget = useCallback(
    (targetId: string) => {
      requestIdRef.current += 1;
      clearSettleTimer();
      commitState({
        ...stateRef.current,
        status: "blocked",
        currentStep: null,
        message: `Guide target disappeared: ${targetId}`,
        error: "",
      });
    },
    [clearSettleTimer, commitState],
  );

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      clearSettleTimer();
    };
  }, [clearSettleTimer]);

  const overlayStep = useMemo(() => {
    return state.currentStep === null ? null : resultToOverlayStep(state.currentStep);
  }, [state.currentStep]);

  return {
    state,
    overlayStep,
    start,
    stop,
    completeCurrentStep,
    handleMissingTarget,
  };
}
