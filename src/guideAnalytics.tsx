import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from "react";
import type { ReactNode } from "react";
import type { GuideMode } from "./guideEngine";
import { guideOptions } from "./guideCatalog";

/* ============================================================
   Model
   ============================================================ */
export type FlowStat = {
  goal: string;
  label: string;
  route: string;
  starts: number;
  completes: number;
  autopilotStarts: number;
};

export type QuestionStat = { text: string; count: number };

export type GuideAnalyticsState = {
  flows: Record<string, FlowStat>;
  dailyRuns: number[]; // last 14 days; last index = today
  questions: QuestionStat[];
  liveEvents: number; // walkthroughs recorded this session (for the "live" pulse)
};

const trendDays = 14;

// Believable baseline so the dashboard reads as an in-use product.
const flowSeed: Record<string, { starts: number; completes: number; autopilot: number }> = {
  "turn off weekly summary emails": { starts: 412, completes: 379, autopilot: 128 },
  "add Riley Novak as a contact": { starts: 356, completes: 311, autopilot: 96 },
  "move HelioWorks rollout to Negotiation": { starts: 288, completes: 251, autopilot: 74 },
  "generate a pipeline report": { starts: 244, completes: 208, autopilot: 61 },
  "invite a teammate": { starts: 201, completes: 179, autopilot: 44 },
  "search contacts": { starts: 187, completes: 172, autopilot: 20 },
  "connect Slack": { starts: 156, completes: 121, autopilot: 39 },
  "create a new task": { starts: 143, completes: 128, autopilot: 33 }
};

function seedState(): GuideAnalyticsState {
  const flows: Record<string, FlowStat> = {};
  for (const option of guideOptions) {
    const seed = flowSeed[option.goal] ?? { starts: 40, completes: 34, autopilot: 8 };
    flows[option.goal] = {
      goal: option.goal,
      label: option.label,
      route: option.route,
      starts: seed.starts,
      completes: seed.completes,
      autopilotStarts: seed.autopilot
    };
  }
  return {
    flows,
    dailyRuns: [58, 64, 61, 72, 69, 41, 38, 83, 91, 88, 96, 104, 79, 72],
    questions: [
      { text: "How do I turn off weekly summary emails?", count: 342 },
      { text: "Where do I add a new contact?", count: 289 },
      { text: "How do I move a deal to the next stage?", count: 264 },
      { text: "How do I invite a teammate?", count: 198 },
      { text: "How do I generate a pipeline report?", count: 176 },
      { text: "How do I connect Slack?", count: 121 },
      { text: "How do I search my contacts?", count: 98 }
    ],
    liveEvents: 0
  };
}

/* ============================================================
   Reducer
   ============================================================ */
type GuideAnalyticsAction =
  | { type: "start"; goal: string; label: string; route: string; mode: GuideMode }
  | { type: "complete"; goal: string }
  | { type: "question"; text: string }
  | { type: "reset" };

function normalizeQuestion(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function guideAnalyticsReducer(state: GuideAnalyticsState, action: GuideAnalyticsAction): GuideAnalyticsState {
  switch (action.type) {
    case "reset":
      return seedState();

    case "start": {
      const existing = state.flows[action.goal] ?? {
        goal: action.goal,
        label: action.label,
        route: action.route,
        starts: 0,
        completes: 0,
        autopilotStarts: 0
      };
      const dailyRuns = state.dailyRuns.slice();
      dailyRuns[dailyRuns.length - 1] += 1;
      return {
        ...state,
        flows: {
          ...state.flows,
          [action.goal]: {
            ...existing,
            starts: existing.starts + 1,
            autopilotStarts: existing.autopilotStarts + (action.mode === "autopilot" ? 1 : 0)
          }
        },
        dailyRuns,
        liveEvents: state.liveEvents + 1
      };
    }

    case "complete": {
      const existing = state.flows[action.goal];
      if (!existing) {
        return state;
      }
      return {
        ...state,
        flows: { ...state.flows, [action.goal]: { ...existing, completes: existing.completes + 1 } }
      };
    }

    case "question": {
      const normalized = normalizeQuestion(action.text);
      if (normalized.length < 3) {
        return state;
      }
      const index = state.questions.findIndex((question) => normalizeQuestion(question.text) === normalized);
      if (index >= 0) {
        const questions = state.questions.slice();
        questions[index] = { ...questions[index], count: questions[index].count + 1 };
        return { ...state, questions };
      }
      return { ...state, questions: [{ text: action.text.trim(), count: 1 }, ...state.questions] };
    }

    default:
      return state;
  }
}

/* ============================================================
   Persistence
   ============================================================ */
const storageKey = "nimbus-guide-analytics";

function loadState(): GuideAnalyticsState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return seedState();
    }
    const parsed = JSON.parse(raw) as Partial<GuideAnalyticsState>;
    return { ...seedState(), ...parsed, liveEvents: 0 };
  } catch {
    return seedState();
  }
}

/* ============================================================
   Context + hook
   ============================================================ */
export type GuideAnalyticsStore = {
  state: GuideAnalyticsState;
  recordStart: (goal: string, mode: GuideMode) => void;
  recordComplete: (goal: string) => void;
  recordQuestion: (text: string) => void;
  reset: () => void;
};

const GuideAnalyticsContext = createContext<GuideAnalyticsStore | null>(null);

export function GuideAnalyticsProvider(props: { children: ReactNode }) {
  const [state, dispatch] = useReducer(guideAnalyticsReducer, undefined, loadState);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      /* best-effort */
    }
  }, [state]);

  const store = useMemo<GuideAnalyticsStore>(() => {
    const labelFor = (goal: string) => guideOptions.find((option) => option.goal === goal);
    return {
      state,
      recordStart: (goal, mode) => {
        const option = labelFor(goal);
        dispatch({ type: "start", goal, label: option?.label ?? goal, route: option?.route ?? "", mode });
      },
      recordComplete: (goal) => dispatch({ type: "complete", goal }),
      recordQuestion: (text) => dispatch({ type: "question", text }),
      reset: () => dispatch({ type: "reset" })
    };
  }, [state]);

  return <GuideAnalyticsContext.Provider value={store}>{props.children}</GuideAnalyticsContext.Provider>;
}

export function useGuideAnalytics(): GuideAnalyticsStore {
  const store = useContext(GuideAnalyticsContext);
  if (store === null) {
    throw new Error("useGuideAnalytics must be used within a GuideAnalyticsProvider.");
  }
  return store;
}

/* ============================================================
   Derived selectors
   ============================================================ */
export type AdoptionSummary = {
  totalStarts: number;
  totalCompletes: number;
  completionRate: number;
  autopilotShare: number;
  hoursSaved: number;
  ticketsDeflected: number;
  runsThisWeek: number;
  runsPrevWeek: number;
  weekOverWeek: number;
  activeUsers: number;
};

const minutesSavedPerCompletion = 7.5;
const ticketDeflectionRate = 0.32;

export function summarize(state: GuideAnalyticsState): AdoptionSummary {
  const flows = Object.values(state.flows);
  const totalStarts = flows.reduce((sum, flow) => sum + flow.starts, 0);
  const totalCompletes = flows.reduce((sum, flow) => sum + flow.completes, 0);
  const autopilotStarts = flows.reduce((sum, flow) => sum + flow.autopilotStarts, 0);
  const runsThisWeek = state.dailyRuns.slice(-7).reduce((sum, value) => sum + value, 0);
  const runsPrevWeek = state.dailyRuns.slice(-14, -7).reduce((sum, value) => sum + value, 0);

  return {
    totalStarts,
    totalCompletes,
    completionRate: totalStarts > 0 ? totalCompletes / totalStarts : 0,
    autopilotShare: totalStarts > 0 ? autopilotStarts / totalStarts : 0,
    hoursSaved: (totalCompletes * minutesSavedPerCompletion) / 60,
    ticketsDeflected: Math.round(totalCompletes * ticketDeflectionRate),
    runsThisWeek,
    runsPrevWeek,
    weekOverWeek: runsPrevWeek > 0 ? (runsThisWeek - runsPrevWeek) / runsPrevWeek : 0,
    activeUsers: Math.max(1, Math.round(totalStarts * 0.21))
  };
}

export function flowsByVolume(state: GuideAnalyticsState): FlowStat[] {
  return Object.values(state.flows).sort((a, b) => b.starts - a.starts);
}

export function topQuestions(state: GuideAnalyticsState, limit = 7): QuestionStat[] {
  return [...state.questions].sort((a, b) => b.count - a.count).slice(0, limit);
}
