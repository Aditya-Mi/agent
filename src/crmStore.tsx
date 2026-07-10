import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from "react";
import type { ReactNode } from "react";

/* ============================================================
   Entity types
   ============================================================ */
export type ContactStatus = "Customer" | "Prospect" | "Lead";
export type DealStage = "Qualified" | "Proposal" | "Negotiation" | "Won";
export type TaskPriority = "High" | "Medium" | "Low";
export type TaskStatus = "Open" | "Due today" | "Overdue" | "Done";
export type IntegrationStatus = "Connected" | "Not connected";

export type Contact = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: ContactStatus;
  owner: string;
  lastContact: string;
  guideId: string;
};

export type Deal = {
  id: string;
  name: string;
  company: string;
  amount: number;
  stage: DealStage;
  owner: string;
  probability: number;
  closeDate: string;
  guideId: string;
};

export type Task = {
  id: string;
  title: string;
  account: string;
  owner: string;
  due: string;
  priority: TaskPriority;
  status: TaskStatus;
  guideId: string;
};

export type Activity = {
  id: string;
  text: string;
  time: string;
};

export type NotificationSetting = {
  label: string;
  guideId: string;
  enabled: boolean;
};

export type TeamMember = {
  name: string;
  role: string;
  guideId: string;
};

export type Integration = {
  name: string;
  status: IntegrationStatus;
  guideId: string;
  actionGuideId: string;
  actionLabel: string;
};

export type Profile = {
  name: string;
  email: string;
  timezone: string;
};

export type ContactDraft = Partial<Pick<Contact, "name" | "company" | "email" | "phone" | "status">>;

export type CrmState = {
  contacts: Contact[];
  deals: Deal[];
  tasks: Task[];
  activities: Activity[];
  notificationSettings: NotificationSetting[];
  team: TeamMember[];
  integrations: Integration[];
  profile: Profile;
  // Transient: values the agent extracted for the next "add contact" form. Not persisted.
  contactDraft: ContactDraft | null;
};

/* ============================================================
   Seed data
   ============================================================ */
export const dealStages: DealStage[] = ["Qualified", "Proposal", "Negotiation", "Won"];

function seedState(): CrmState {
  return {
    contacts: [
      { id: "contact-sarah-chen", name: "Sarah Chen", company: "Acme Corp", email: "sarah.chen@acme.example", phone: "(415) 555-0188", status: "Customer", owner: "Maya", lastContact: "Today", guideId: "contact-sarah-chen" },
      { id: "contact-jordan-lee", name: "Jordan Lee", company: "Northstar Labs", email: "jordan@northstar.example", phone: "(212) 555-0142", status: "Prospect", owner: "Owen", lastContact: "Yesterday", guideId: "contact-jordan-lee" },
      { id: "contact-priya-shah", name: "Priya Shah", company: "HelioWorks", email: "priya@helioworks.example", phone: "(650) 555-0109", status: "Lead", owner: "Maya", lastContact: "3 days ago", guideId: "contact-priya-shah" },
      { id: "contact-marco-rivera", name: "Marco Rivera", company: "Bluebird Health", email: "marco@bluebird.example", phone: "(312) 555-0161", status: "Customer", owner: "Ava", lastContact: "Last week", guideId: "contact-marco-rivera" }
    ],
    deals: [
      { id: "deal-acme-expansion", name: "Acme expansion", company: "Acme Corp", amount: 84000, stage: "Negotiation", owner: "Maya", probability: 72, closeDate: "Jul 18", guideId: "deal-acme-expansion" },
      { id: "deal-northstar-pilot", name: "Northstar pilot", company: "Northstar Labs", amount: 32000, stage: "Proposal", owner: "Owen", probability: 48, closeDate: "Jul 24", guideId: "deal-northstar-pilot" },
      { id: "deal-helioworks-rollout", name: "HelioWorks rollout", company: "HelioWorks", amount: 118000, stage: "Qualified", owner: "Maya", probability: 35, closeDate: "Aug 02", guideId: "deal-helioworks-rollout" },
      { id: "deal-bluebird-renewal", name: "Bluebird renewal", company: "Bluebird Health", amount: 56000, stage: "Won", owner: "Ava", probability: 100, closeDate: "Closed", guideId: "deal-bluebird-renewal" }
    ],
    tasks: [
      { id: "task-send-revised-proposal", title: "Send revised proposal", account: "Acme Corp", owner: "Maya", due: "Today", priority: "High", status: "Due today", guideId: "task-send-revised-proposal" },
      { id: "task-schedule-discovery-call", title: "Schedule discovery call", account: "HelioWorks", owner: "Maya", due: "Tomorrow", priority: "Medium", status: "Open", guideId: "task-schedule-discovery-call" },
      { id: "task-review-security-questionnaire", title: "Review security questionnaire", account: "Northstar Labs", owner: "Owen", due: "Yesterday", priority: "High", status: "Overdue", guideId: "task-review-security-questionnaire" },
      { id: "task-confirm-renewal-paperwork", title: "Confirm renewal paperwork", account: "Bluebird Health", owner: "Ava", due: "Friday", priority: "Low", status: "Open", guideId: "task-confirm-renewal-paperwork" }
    ],
    activities: [
      { id: "seed-activity-1", text: "Sarah Chen opened the Q3 expansion proposal.", time: "8 min ago" },
      { id: "seed-activity-2", text: "Maya moved Acme expansion to Negotiation.", time: "22 min ago" },
      { id: "seed-activity-3", text: "Northstar Labs requested security review.", time: "1 hr ago" },
      { id: "seed-activity-4", text: "Bluebird Health renewal marked as won.", time: "Yesterday" }
    ],
    notificationSettings: [
      { label: "Weekly summary email", guideId: "notifications-weekly-summary-toggle", enabled: true },
      { label: "Deal stage changes", guideId: "notifications-deal-stage-changes-toggle", enabled: true },
      { label: "Overdue task reminders", guideId: "notifications-overdue-task-reminders-toggle", enabled: true },
      { label: "Proposal viewed alerts", guideId: "notifications-proposal-viewed-toggle", enabled: true },
      { label: "High-value deal alerts", guideId: "notifications-high-value-deal-toggle", enabled: false }
    ],
    team: [
      { name: "Maya Patel", role: "Admin", guideId: "settings-team-maya-patel" },
      { name: "Owen Brooks", role: "Sales", guideId: "settings-team-owen-brooks" },
      { name: "Ava Stone", role: "Sales", guideId: "settings-team-ava-stone" }
    ],
    integrations: [
      { name: "Slack", status: "Not connected", guideId: "settings-integration-slack", actionGuideId: "settings-connect-slack", actionLabel: "Connect" },
      { name: "Gmail", status: "Connected", guideId: "settings-integration-gmail", actionGuideId: "settings-manage-gmail", actionLabel: "Manage" },
      { name: "HubSpot Import", status: "Not connected", guideId: "settings-integration-hubspot-import", actionGuideId: "settings-run-hubspot-import", actionLabel: "Run import" }
    ],
    profile: {
      name: "Maya Patel",
      email: "maya@nimbus.example",
      timezone: "Pacific Time"
    },
    contactDraft: null
  };
}

/* ============================================================
   Actions + reducer
   ============================================================ */
export type CrmAction =
  | { type: "reset" }
  | { type: "addContact"; contact: Omit<Contact, "id" | "guideId"> }
  | { type: "updateContact"; id: string; changes: Partial<Omit<Contact, "id" | "guideId">> }
  | { type: "addDeal"; deal: Omit<Deal, "id" | "guideId"> }
  | { type: "moveDeal"; id: string; stage: DealStage }
  | { type: "updateDeal"; id: string; changes: Partial<Omit<Deal, "id" | "guideId">> }
  | { type: "addTask"; task: Omit<Task, "id" | "guideId"> }
  | { type: "completeTask"; id: string }
  | { type: "snoozeTask"; id: string }
  | { type: "toggleNotification"; guideId: string }
  | { type: "inviteTeammate"; member: { name: string; role: string } }
  | { type: "activateIntegration"; name: string }
  | { type: "updateProfile"; changes: Partial<Profile> }
  | { type: "logActivity"; text: string }
  | { type: "setContactDraft"; draft: ContactDraft | null }
  | { type: "restore"; snapshot: CrmState };

function slugify(value: string): string {
  const base = value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return base.length > 0 ? base : "item";
}

function uniqueGuideId(prefix: string, base: string, taken: Set<string>): string {
  const root = `${prefix}-${slugify(base)}`;
  if (!taken.has(root)) {
    return root;
  }
  let index = 2;
  while (taken.has(`${root}-${index}`)) {
    index += 1;
  }
  return `${root}-${index}`;
}

function withActivity(state: CrmState, text: string): Activity[] {
  const activity: Activity = { id: `activity-${Date.now()}`, text, time: "Just now" };
  return [activity, ...state.activities].slice(0, 12);
}

function crmReducer(state: CrmState, action: CrmAction): CrmState {
  switch (action.type) {
    case "reset":
      return seedState();

    case "addContact": {
      const takenIds = new Set(state.contacts.map((contact) => contact.id));
      const id = uniqueGuideId("contact", action.contact.name, takenIds);
      const contact: Contact = { ...action.contact, id, guideId: id };
      return {
        ...state,
        contacts: [contact, ...state.contacts],
        activities: withActivity(state, `${contact.name} was added to contacts.`),
        contactDraft: null
      };
    }

    case "setContactDraft":
      return { ...state, contactDraft: action.draft };

    case "restore":
      return { ...action.snapshot, contactDraft: null };

    case "updateContact":
      return {
        ...state,
        contacts: state.contacts.map((contact) => (contact.id === action.id ? { ...contact, ...action.changes } : contact))
      };

    case "addDeal": {
      const takenIds = new Set(state.deals.map((deal) => deal.id));
      const id = uniqueGuideId("deal", action.deal.name, takenIds);
      const deal: Deal = { ...action.deal, id, guideId: id };
      return {
        ...state,
        deals: [deal, ...state.deals],
        activities: withActivity(state, `New deal created: ${deal.name}.`)
      };
    }

    case "moveDeal": {
      const target = state.deals.find((deal) => deal.id === action.id);
      if (!target || target.stage === action.stage) {
        return state;
      }
      const probability = action.stage === "Won" ? 100 : Math.max(target.probability, stageFloorProbability(action.stage));
      return {
        ...state,
        deals: state.deals.map((deal) => (deal.id === action.id ? { ...deal, stage: action.stage, probability } : deal)),
        activities: withActivity(state, `${target.name} moved to ${action.stage}.`)
      };
    }

    case "updateDeal":
      return {
        ...state,
        deals: state.deals.map((deal) => (deal.id === action.id ? { ...deal, ...action.changes } : deal))
      };

    case "addTask": {
      const takenIds = new Set(state.tasks.map((task) => task.id));
      const id = uniqueGuideId("task", action.task.title, takenIds);
      const task: Task = { ...action.task, id, guideId: id };
      return {
        ...state,
        tasks: [task, ...state.tasks],
        activities: withActivity(state, `Task created: ${task.title}.`)
      };
    }

    case "completeTask": {
      const target = state.tasks.find((task) => task.id === action.id);
      return {
        ...state,
        tasks: state.tasks.map((task) => (task.id === action.id ? { ...task, status: "Done" } : task)),
        activities: target ? withActivity(state, `Task completed: ${target.title}.`) : state.activities
      };
    }

    case "snoozeTask":
      return {
        ...state,
        tasks: state.tasks.map((task) => (task.id === action.id ? { ...task, status: "Open", due: "Tomorrow" } : task))
      };

    case "toggleNotification":
      return {
        ...state,
        notificationSettings: state.notificationSettings.map((setting) =>
          setting.guideId === action.guideId ? { ...setting, enabled: !setting.enabled } : setting
        )
      };

    case "inviteTeammate": {
      const takenIds = new Set(state.team.map((member) => member.guideId));
      const guideId = uniqueGuideId("settings-team", action.member.name, takenIds);
      if (state.team.some((member) => member.name === action.member.name)) {
        return state;
      }
      return {
        ...state,
        team: [...state.team, { name: action.member.name, role: action.member.role, guideId }],
        activities: withActivity(state, `${action.member.name} was invited to the workspace.`)
      };
    }

    case "activateIntegration":
      return {
        ...state,
        integrations: state.integrations.map((integration) =>
          integration.name === action.name
            ? { ...integration, status: "Connected", actionLabel: integration.name === "Gmail" ? "Manage" : "Connected" }
            : integration
        ),
        activities: withActivity(state, `${action.name} integration connected.`)
      };

    case "updateProfile":
      return { ...state, profile: { ...state.profile, ...action.changes } };

    case "logActivity":
      return { ...state, activities: withActivity(state, action.text) };

    default:
      return state;
  }
}

function stageFloorProbability(stage: DealStage): number {
  switch (stage) {
    case "Qualified":
      return 30;
    case "Proposal":
      return 50;
    case "Negotiation":
      return 72;
    case "Won":
      return 100;
  }
}

/* ============================================================
   Persistence
   ============================================================ */
const storageKey = "nimbus-crm-state";

function loadState(): CrmState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return seedState();
    }
    const parsed = JSON.parse(raw) as Partial<CrmState>;
    // Shallow-merge onto the seed so newly added fields are always present.
    return { ...seedState(), ...parsed };
  } catch {
    return seedState();
  }
}

/* ============================================================
   Context + hook
   ============================================================ */
export type CrmStore = {
  state: CrmState;
  addContact: (contact: Omit<Contact, "id" | "guideId">) => void;
  updateContact: (id: string, changes: Partial<Omit<Contact, "id" | "guideId">>) => void;
  addDeal: (deal: Omit<Deal, "id" | "guideId">) => void;
  moveDeal: (id: string, stage: DealStage) => void;
  updateDeal: (id: string, changes: Partial<Omit<Deal, "id" | "guideId">>) => void;
  addTask: (task: Omit<Task, "id" | "guideId">) => void;
  completeTask: (id: string) => void;
  snoozeTask: (id: string) => void;
  toggleNotification: (guideId: string) => void;
  inviteTeammate: (member: { name: string; role: string }) => void;
  activateIntegration: (name: string) => void;
  updateProfile: (changes: Partial<Profile>) => void;
  logActivity: (text: string) => void;
  setContactDraft: (draft: ContactDraft | null) => void;
  restore: (snapshot: CrmState) => void;
  reset: () => void;
};

const CrmContext = createContext<CrmStore | null>(null);

export function CrmProvider(props: { children: ReactNode }) {
  const [state, dispatch] = useReducer(crmReducer, undefined, loadState);

  useEffect(() => {
    try {
      // Don't persist the transient contact draft.
      const { contactDraft: _draft, ...persistable } = state;
      window.localStorage.setItem(storageKey, JSON.stringify(persistable));
    } catch {
      /* persistence is best-effort */
    }
  }, [state]);

  const store = useMemo<CrmStore>(
    () => ({
      state,
      addContact: (contact) => dispatch({ type: "addContact", contact }),
      updateContact: (id, changes) => dispatch({ type: "updateContact", id, changes }),
      addDeal: (deal) => dispatch({ type: "addDeal", deal }),
      moveDeal: (id, stage) => dispatch({ type: "moveDeal", id, stage }),
      updateDeal: (id, changes) => dispatch({ type: "updateDeal", id, changes }),
      addTask: (task) => dispatch({ type: "addTask", task }),
      completeTask: (id) => dispatch({ type: "completeTask", id }),
      snoozeTask: (id) => dispatch({ type: "snoozeTask", id }),
      toggleNotification: (guideId) => dispatch({ type: "toggleNotification", guideId }),
      inviteTeammate: (member) => dispatch({ type: "inviteTeammate", member }),
      activateIntegration: (name) => dispatch({ type: "activateIntegration", name }),
      updateProfile: (changes) => dispatch({ type: "updateProfile", changes }),
      logActivity: (text) => dispatch({ type: "logActivity", text }),
      setContactDraft: (draft) => dispatch({ type: "setContactDraft", draft }),
      restore: (snapshot) => dispatch({ type: "restore", snapshot }),
      reset: () => dispatch({ type: "reset" })
    }),
    [state]
  );

  return <CrmContext.Provider value={store}>{props.children}</CrmContext.Provider>;
}

export function useCrm(): CrmStore {
  const store = useContext(CrmContext);
  if (store === null) {
    throw new Error("useCrm must be used within a CrmProvider.");
  }
  return store;
}

/* ============================================================
   Derived helpers
   ============================================================ */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

export function formatCompactCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(amount);
}
