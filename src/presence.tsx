import { createContext, useCallback, useContext, useMemo, useReducer } from "react";
import type { ReactNode } from "react";

export type Teammate = { name: string; initials: string; you?: boolean };

export const onlineTeammates: Teammate[] = [
  { name: "Maya Patel", initials: "MP", you: true },
  { name: "Owen Brooks", initials: "OB" },
  { name: "Ava Stone", initials: "AS" }
];

// Believable "someone else is working" events for the live ticker.
const liveEventPool = [
  "Owen updated the Northstar pilot deal.",
  "Ava logged a call with Bluebird Health.",
  "Priya Shah opened your Q3 proposal.",
  "A new lead came in from the website.",
  "Owen moved Acme expansion notes to the deal.",
  "Ava completed a follow-up task.",
  "Northstar Labs viewed the pricing page.",
  "Marco Rivera replied to your email.",
  "Owen added a note to HelioWorks rollout.",
  "A deal was forecast to close this month."
];

export function randomLiveEvent(): string {
  return liveEventPool[Math.floor(Math.random() * liveEventPool.length)];
}

export type PresenceNotification = { id: string; text: string; at: number; read: boolean };

type PresenceState = { notifications: PresenceNotification[] };

type PresenceAction =
  | { type: "push"; text: string }
  | { type: "markAllRead" }
  | { type: "reset" };

function seedNotifications(): PresenceNotification[] {
  const now = Date.now();
  return [
    { id: "seed-n-1", text: "Owen mentioned you on Northstar pilot.", at: now - 6 * 60000, read: false },
    { id: "seed-n-2", text: "Bluebird Health renewal was marked won.", at: now - 42 * 60000, read: true }
  ];
}

function reducer(state: PresenceState, action: PresenceAction): PresenceState {
  switch (action.type) {
    case "push":
      return {
        notifications: [{ id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: action.text, at: Date.now(), read: false }, ...state.notifications].slice(0, 20)
      };
    case "markAllRead":
      return { notifications: state.notifications.map((notification) => ({ ...notification, read: true })) };
    case "reset":
      return { notifications: seedNotifications() };
    default:
      return state;
  }
}

export type PresenceStore = {
  online: Teammate[];
  notifications: PresenceNotification[];
  unreadCount: number;
  push: (text: string) => void;
  markAllRead: () => void;
  reset: () => void;
};

const PresenceContext = createContext<PresenceStore | null>(null);

export function PresenceProvider(props: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({ notifications: seedNotifications() }));

  const push = useCallback((text: string) => dispatch({ type: "push", text }), []);
  const markAllRead = useCallback(() => dispatch({ type: "markAllRead" }), []);
  const reset = useCallback(() => dispatch({ type: "reset" }), []);

  const store = useMemo<PresenceStore>(() => ({
    online: onlineTeammates,
    notifications: state.notifications,
    unreadCount: state.notifications.filter((notification) => !notification.read).length,
    push,
    markAllRead,
    reset
  }), [state.notifications, push, markAllRead, reset]);

  return <PresenceContext.Provider value={store}>{props.children}</PresenceContext.Provider>;
}

export function usePresence(): PresenceStore {
  const store = useContext(PresenceContext);
  if (store === null) {
    throw new Error("usePresence must be used within a PresenceProvider.");
  }
  return store;
}
