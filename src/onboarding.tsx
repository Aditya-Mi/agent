import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from "react";
import type { ReactNode } from "react";

export type OnboardingStep = {
  key: string;
  label: string;
  description: string;
  goal: string;
};

export const onboardingSteps: OnboardingStep[] = [
  { key: "add_contact", label: "Add your first contact", description: "Capture a new lead in seconds.", goal: "add Riley Novak as a contact" },
  { key: "move_deal", label: "Move a deal forward", description: "Advance a deal to Negotiation.", goal: "move HelioWorks rollout to Negotiation" },
  { key: "create_task", label: "Create a follow-up task", description: "Never drop a next step.", goal: "create a new task" },
  { key: "invite_teammate", label: "Invite a teammate", description: "Bring your team into the workspace.", goal: "invite a teammate" }
];

type OnboardingState = {
  done: string[];
  dismissed: boolean;
  welcomed: boolean;
};

type OnboardingAction =
  | { type: "completeByGoal"; goal: string }
  | { type: "complete"; key: string }
  | { type: "dismiss" }
  | { type: "welcomed" }
  | { type: "reset" };

function initialState(): OnboardingState {
  return { done: [], dismissed: false, welcomed: false };
}

function reducer(state: OnboardingState, action: OnboardingAction): OnboardingState {
  switch (action.type) {
    case "completeByGoal": {
      const step = onboardingSteps.find((candidate) => candidate.goal === action.goal);
      if (!step || state.done.includes(step.key)) {
        return state;
      }
      return { ...state, done: [...state.done, step.key] };
    }
    case "complete":
      return state.done.includes(action.key) ? state : { ...state, done: [...state.done, action.key] };
    case "dismiss":
      return { ...state, dismissed: true };
    case "welcomed":
      return state.welcomed ? state : { ...state, welcomed: true };
    case "reset":
      return initialState();
    default:
      return state;
  }
}

const storageKey = "nimbus-onboarding";

function loadState(): OnboardingState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return initialState();
    }
    return { ...initialState(), ...(JSON.parse(raw) as Partial<OnboardingState>) };
  } catch {
    return initialState();
  }
}

export type OnboardingStore = {
  state: OnboardingState;
  steps: OnboardingStep[];
  completeCount: number;
  allDone: boolean;
  completeByGoal: (goal: string) => void;
  complete: (key: string) => void;
  dismiss: () => void;
  markWelcomed: () => void;
  reset: () => void;
};

const OnboardingContext = createContext<OnboardingStore | null>(null);

export function OnboardingProvider(props: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      /* best-effort */
    }
  }, [state]);

  const store = useMemo<OnboardingStore>(() => ({
    state,
    steps: onboardingSteps,
    completeCount: state.done.length,
    allDone: state.done.length >= onboardingSteps.length,
    completeByGoal: (goal) => dispatch({ type: "completeByGoal", goal }),
    complete: (key) => dispatch({ type: "complete", key }),
    dismiss: () => dispatch({ type: "dismiss" }),
    markWelcomed: () => dispatch({ type: "welcomed" }),
    reset: () => dispatch({ type: "reset" })
  }), [state]);

  return <OnboardingContext.Provider value={store}>{props.children}</OnboardingContext.Provider>;
}

export function useOnboarding(): OnboardingStore {
  const store = useContext(OnboardingContext);
  if (store === null) {
    throw new Error("useOnboarding must be used within an OnboardingProvider.");
  }
  return store;
}

// Non-throwing variant for the widget, which may render before the provider in some trees.
export function useOptionalOnboarding(): OnboardingStore | null {
  return useContext(OnboardingContext);
}
