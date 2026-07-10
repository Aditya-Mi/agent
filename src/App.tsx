import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { JSX } from "react";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Activity, BarChart3, Bell, Check, CheckSquare, Handshake, LayoutDashboard, Moon, Search, Settings, Sparkles, Sun, Users, Zap } from "lucide-react";
import { GuideWidget } from "./GuideWidget";
import { AutopilotCursor } from "./AutopilotCursor";
import { useTheme } from "./useTheme";
import type { GuideBrain, GuideSessionState } from "./guideEngine";
import { GuideOverlay } from "./guideOverlay";
import { createLlmGuideBrain } from "./llmGuideBrain";
import { createScriptedGuideBrain } from "./scriptedGuideBrain";
import { collectGuideSnapshot } from "./guideSnapshot";
import { useGuideEngine } from "./useGuideEngine";
import { CrmProvider, dealStages, formatCompactCurrency, formatCurrency, useCrm } from "./crmStore";
import type { ContactDraft, ContactStatus, CrmState, DealStage, TaskPriority, TaskStatus } from "./crmStore";
import { ToastProvider, useToast } from "./toast";
import { GuideAnalyticsProvider, flowsByVolume, summarize, topQuestions, useGuideAnalytics } from "./guideAnalytics";
import { CommandPalette } from "./CommandPalette";
import { OnboardingProvider, useOnboarding } from "./onboarding";
import { PresenterMode } from "./PresenterMode";
import { PresenceProvider, randomLiveEvent, usePresence } from "./presence";

declare global {
  interface Window {
    __collectGuideSnapshot?: typeof collectGuideSnapshot;
    __setGuideBrain?: (brain: GuideBrain) => void;
    __startGuideSession?: (goal: string) => void;
    __stopGuideSession?: () => void;
    __getGuideSessionState?: () => GuideSessionState;
    __askNimbus?: (text: string) => void;
    __togglePresenter?: () => void;
  }
}

type ContactStatusFilter = ContactStatus | "All statuses";
type BadgeTone = "blue" | "green" | "amber" | "red" | "gray";

type RouteMeta = {
  title: string;
  description: string;
};

// Prefilled demo inputs used by guided "save" flows (store assigns id + guideId).
const demoContactInput = {
  name: "Riley Novak",
  company: "Atlas Foods",
  email: "riley.novak@atlas.example",
  phone: "(503) 555-0194",
  status: "Lead" as ContactStatus,
  owner: "Maya",
  lastContact: "Just now"
};
const importedContactInput = {
  name: "Nina Park",
  company: "Evergreen Solar",
  email: "nina@evergreen.example",
  phone: "(206) 555-0182",
  status: "Prospect" as ContactStatus,
  owner: "Owen",
  lastContact: "Imported now"
};
const demoDealInput = {
  name: "Evergreen Solar expansion",
  company: "Evergreen Solar",
  amount: 64000,
  stage: "Qualified" as DealStage,
  owner: "Maya",
  probability: 28,
  closeDate: "Aug 18"
};
const demoTaskInput = {
  title: "Call Riley Novak",
  account: "Atlas Foods",
  owner: "Maya",
  due: "Today",
  priority: "Medium" as TaskPriority,
  status: "Open" as TaskStatus
};

const routeMeta: Record<string, RouteMeta> = {
  "/": { title: "Dashboard", description: "Track pipeline health and recent movement." },
  "/contacts": { title: "Contacts", description: "Manage customer relationships and touchpoints." },
  "/deals": { title: "Deals", description: "Review deal stages, ownership, and close dates." },
  "/tasks": { title: "Tasks", description: "Coordinate follow-ups across accounts." },
  "/reports": { title: "Reports", description: "Inspect forecast and pipeline performance." },
  "/adoption": { title: "AI Adoption", description: "How your team is adopting the in-app AI guide." },
  "/settings": { title: "Settings", description: "Manage workspace profile, team, and tools." }
};

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true, guideId: "sidebar-dashboard" },
  { to: "/contacts", label: "Contacts", icon: Users, guideId: "sidebar-contacts" },
  { to: "/deals", label: "Deals", icon: Handshake, guideId: "sidebar-deals" },
  { to: "/tasks", label: "Tasks", icon: CheckSquare, guideId: "sidebar-tasks" },
  { to: "/reports", label: "Reports", icon: BarChart3, guideId: "sidebar-reports" },
  { to: "/adoption", label: "AI Adoption", icon: Activity, guideId: "sidebar-adoption" },
  { to: "/settings", label: "Settings", icon: Settings, guideId: "sidebar-settings" }
];

const reportBars = [48, 64, 42, 76, 58, 86, 72, 94];

function badgeToneForValue(value: ContactStatus | DealStage | TaskPriority | TaskStatus): BadgeTone {
  switch (value) {
    case "Customer":
    case "Won":
    case "Done":
      return "green";
    case "Prospect":
    case "Proposal":
    case "Due today":
    case "Medium":
      return "amber";
    case "Lead":
    case "Qualified":
    case "Open":
    case "Low":
      return "blue";
    case "Overdue":
    case "High":
      return "red";
    case "Negotiation":
      return "gray";
    default:
      return "gray";
  }
}

// Show a brief skeleton the first time each surface is seen this session (feels like fetching).
// Kept under the guide's 450ms settle delay so guided targets always exist when the brain checks.
const loadedSurfaces = new Set<string>();

function useSimulatedLoad(key: string, ms = 380): boolean {
  const [loading, setLoading] = useState(() => !loadedSurfaces.has(key));
  useEffect(() => {
    if (loadedSurfaces.has(key)) {
      return;
    }
    const timer = window.setTimeout(() => {
      loadedSurfaces.add(key);
      setLoading(false);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [key, ms]);
  return loading;
}

function TableSkeleton(props: { rows?: number }): JSX.Element {
  return (
    <div className="skeleton-list" aria-hidden="true">
      {Array.from({ length: props.rows ?? 4 }).map((_, index) => (
        <div className="skeleton skeleton-row" key={index} />
      ))}
    </div>
  );
}

type DashboardInsight = {
  id: string;
  tone: "warning" | "info" | "success";
  title: string;
  detail: string;
};

function buildDashboardInsights(state: CrmState): DashboardInsight[] {
  const insights: DashboardInsight[] = [];

  const overdue = state.tasks.filter((task) => task.status === "Overdue");
  if (overdue.length > 0) {
    insights.push({
      id: "insight-overdue",
      tone: "warning",
      title: `${overdue.length} task${overdue.length === 1 ? "" : "s"} overdue`,
      detail: `Follow up on ${overdue.map((task) => task.account).join(", ")} to keep deals moving.`
    });
  }

  const negotiation = state.deals.filter((deal) => deal.stage === "Negotiation");
  if (negotiation.length > 0) {
    const value = negotiation.reduce((sum, deal) => sum + deal.amount, 0);
    insights.push({
      id: "insight-negotiation",
      tone: "info",
      title: `${formatCompactCurrency(value)} in active negotiation`,
      detail: `${negotiation.map((deal) => deal.name).join(", ")} — closest to closing this quarter.`
    });
  }

  const leads = state.contacts.filter((contact) => contact.status === "Lead");
  if (leads.length > 0) {
    insights.push({
      id: "insight-leads",
      tone: "info",
      title: `${leads.length} lead${leads.length === 1 ? "" : "s"} awaiting outreach`,
      detail: `${leads.map((contact) => contact.name).join(", ")} haven't been contacted this week.`
    });
  }

  const won = state.deals.filter((deal) => deal.stage === "Won");
  if (won.length > 0) {
    insights.push({
      id: "insight-won",
      tone: "success",
      title: `${formatCompactCurrency(won.reduce((sum, deal) => sum + deal.amount, 0))} won this quarter`,
      detail: `${won.length} deal${won.length === 1 ? "" : "s"} closed — nice momentum.`
    });
  }

  return insights.slice(0, 4);
}

function App(): JSX.Element {
  return (
    <CrmProvider>
      <GuideAnalyticsProvider>
        <OnboardingProvider>
          <PresenceProvider>
            <ToastProvider>
              <AppRoot />
            </ToastProvider>
          </PresenceProvider>
        </OnboardingProvider>
      </GuideAnalyticsProvider>
    </CrmProvider>
  );
}

function AppRoot(): JSX.Element {
  const crm = useCrm();
  const analytics = useGuideAnalytics();
  const onboarding = useOnboarding();
  const { toast } = useToast();
  const presence = usePresence();
  const crmSnapshotRef = useRef<CrmState | null>(null);
  const [guideBrain, setGuideBrain] = useState<GuideBrain>(() =>
    createLlmGuideBrain({
      endpoint: import.meta.env.VITE_GUIDE_LLM_ENDPOINT,
      fallbackBrain: createScriptedGuideBrain()
    })
  );
  const guideBrainRef = useRef<GuideBrain>(guideBrain);
  const requestNextGuideStep = useCallback<GuideBrain>((request) => guideBrainRef.current(request), []);
  const guide = useGuideEngine({ requestNextStep: requestNextGuideStep });
  const [demoResetKey, setDemoResetKey] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const resetDemo = useCallback(() => {
    guide.stop();
    crm.reset();
    analytics.reset();
    onboarding.reset();
    presence.reset();
    loadedSurfaces.clear();
    setDemoResetKey((currentKey) => currentKey + 1);
  }, [guide.stop, crm.reset, analytics.reset, onboarding.reset, presence.reset]);

  // Live telemetry: record walkthrough starts + completions into adoption analytics.
  // Detect a session start by any inactive->active transition (thinking/guiding may be
  // batched into one render, so we can't rely on observing "thinking" specifically).
  const prevGuideStatusRef = useRef<GuideSessionState["status"]>(guide.state.status);
  useEffect(() => {
    const activeStatuses: GuideSessionState["status"][] = ["thinking", "guiding", "transitioning"];
    const previous = prevGuideStatusRef.current;
    const current = guide.state.status;
    if (previous === current) {
      return;
    }
    prevGuideStatusRef.current = current;
    if (!activeStatuses.includes(previous) && activeStatuses.includes(current)) {
      // Snapshot CRM data before the walkthrough so we can offer Undo afterward.
      crmSnapshotRef.current = crm.state;
      analytics.recordStart(guide.state.goal, guide.state.mode);
    } else if (current === "done") {
      analytics.recordComplete(guide.state.goal);
      onboarding.completeByGoal(guide.state.goal);
      const before = crmSnapshotRef.current;
      // If the walkthrough actually changed CRM data, offer to undo it.
      if (before !== null && before !== crm.state) {
        toast({
          tone: "success",
          title: "Done",
          message: guide.state.message || "Action completed.",
          action: {
            label: "Undo",
            onClick: () => {
              crm.restore(before);
              toast({ tone: "info", title: "Reverted", message: "That change was undone." });
            }
          }
        });
      }
    }
  }, [guide.state.status, guide.state.goal, guide.state.mode, crm, analytics, onboarding, toast]);

  // Faux real-time: periodically emit "someone else is working" events into the
  // activity feed + notifications. Paused during walkthroughs and when the tab is hidden.
  const guideActive = guide.state.status === "thinking" || guide.state.status === "guiding" || guide.state.status === "transitioning";
  const guideActiveRef = useRef(guideActive);
  guideActiveRef.current = guideActive;
  const logActivityRef = useRef(crm.logActivity);
  logActivityRef.current = crm.logActivity;
  const pushNotificationRef = useRef(presence.push);
  pushNotificationRef.current = presence.push;

  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (!guideActiveRef.current && !document.hidden) {
          const text = randomLiveEvent();
          logActivityRef.current(text);
          pushNotificationRef.current(text);
        }
        schedule();
      }, 14000 + Math.random() * 10000);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    window.__collectGuideSnapshot = collectGuideSnapshot;
    window.__setGuideBrain = (brain: GuideBrain) => {
      guideBrainRef.current = brain;
      setGuideBrain(() => brain);
    };
    window.__startGuideSession = guide.start;
    window.__stopGuideSession = guide.stop;
    window.__getGuideSessionState = () => guide.state;

    return () => {
      delete window.__collectGuideSnapshot;
      delete window.__setGuideBrain;
      delete window.__startGuideSession;
      delete window.__stopGuideSession;
      delete window.__getGuideSessionState;
    };
  }, [guide.start, guide.stop, guide.state]);

  return (
    <BrowserRouter>
      <AppShell key={demoResetKey} onResetDemo={resetDemo} onOpenSearch={() => setPaletteOpen(true)}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route path="/deals" element={<DealsPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/adoption" element={<AdoptionPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <GuideWidget state={guide.state} onStart={guide.start} onStop={guide.stop} />
      <GuideOverlay
        step={guide.overlayStep}
        onDismiss={guide.stop}
        onMissingTarget={guide.handleMissingTarget}
        onTargetClick={() => guide.completeCurrentStep("click")}
        allowInteractionWithin=".guide-widget, .reset-demo-button, .presenter-panel, .demo-modal"
      />
      <AutopilotCursor state={guide.state} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <PresenterMode onStartGuide={guide.start} onReset={resetDemo} />
    </BrowserRouter>
  );
}

function AppShell(props: { children: ReactNode; onResetDemo: () => void; onOpenSearch: () => void }): JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { state } = useCrm();
  const { toast } = useToast();
  const meta = routeMeta[location.pathname] ?? routeMeta["/"];
  const resetDemo = () => {
    navigate("/", { replace: true });
    props.onResetDemo();
    toast({ tone: "info", title: "Demo reset", message: "Workspace data restored to its starting state." });
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">N</span>
          <div>
            <strong>Nimbus CRM</strong>
            <span>Guided sales workspace</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink data-guide-id={item.guideId} key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
                <Icon size={18} aria-hidden="true" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-card">
          <strong>Demo workspace</strong>
          <span>Seeded CRM data</span>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <div>
            <span className="topbar-eyebrow">Nimbus workspace</span>
            <h1>{meta.title}</h1>
            <p>{meta.description}</p>
          </div>
          <div className="topbar-actions">
            <button className="search-box" type="button" data-guide-id="top-search" onClick={props.onOpenSearch} aria-label="Search or ask Nimbus AI (Command K)">
              <Search size={17} aria-hidden="true" />
              <span className="search-box-placeholder">Search or ask AI…</span>
              <kbd className="search-box-kbd">⌘K</kbd>
            </button>
            <button className="button ghost reset-demo-button" data-guide-id="demo-reset" type="button" onClick={resetDemo}>
              Reset demo
            </button>
            <OnlinePresence />
            <NotificationBell />
            <button
              className="theme-toggle"
              type="button"
              data-guide-id="theme-toggle"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <span className="user-pill" data-guide-id="user-menu">{state.profile.name}</span>
          </div>
        </header>
        {props.children}
      </main>
    </div>
  );
}

function OnlinePresence(): JSX.Element {
  const { online } = usePresence();
  return (
    <div className="online-presence" title={`${online.length} online: ${online.map((teammate) => teammate.name).join(", ")}`}>
      <div className="online-avatars">
        {online.slice(0, 3).map((teammate) => (
          <span className="online-avatar" key={teammate.name} data-you={teammate.you ? "true" : undefined}>{teammate.initials}</span>
        ))}
      </div>
      <span className="online-label"><span className="online-dot" aria-hidden="true" />{online.length} online</span>
    </div>
  );
}

function NotificationBell(): JSX.Element {
  const { notifications, unreadCount, markAllRead } = usePresence();
  const [open, setOpen] = useState(false);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      markAllRead();
    }
  };

  return (
    <div className="bell-wrap">
      <button className="bell-button" type="button" aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`} aria-expanded={open} onClick={toggle}>
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 ? <span className="bell-badge">{unreadCount > 9 ? "9+" : unreadCount}</span> : null}
      </button>
      {open ? (
        <>
          <div className="bell-backdrop" onClick={() => setOpen(false)} />
          <div className="bell-dropdown" role="dialog" aria-label="Notifications">
            <div className="bell-dropdown-head">
              <strong>Notifications</strong>
              <span>{notifications.length}</span>
            </div>
            <div className="bell-list">
              {notifications.length === 0 ? (
                <div className="bell-empty">You're all caught up.</div>
              ) : (
                notifications.map((notification) => (
                  <div className="bell-item" key={notification.id}>
                    <span className="bell-item-dot" aria-hidden="true" />
                    <div>
                      <p>{notification.text}</p>
                      <time>{formatRelativeTime(notification.at)}</time>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function formatRelativeTime(timestamp: number): string {
  const deltaMinutes = Math.round((Date.now() - timestamp) / 60000);
  if (deltaMinutes < 1) {
    return "just now";
  }
  if (deltaMinutes < 60) {
    return `${deltaMinutes}m ago`;
  }
  const hours = Math.round(deltaMinutes / 60);
  return `${hours}h ago`;
}

function PageHeader(props: { eyebrow: string; title: string; description: string }): JSX.Element {
  return (
    <section className="page-header">
      <span>{props.eyebrow}</span>
      <h2>{props.title}</h2>
      <p>{props.description}</p>
    </section>
  );
}

function StatCard(props: { label: string; value: string; detail: string; trend?: string; guideId?: string }): JSX.Element {
  return (
    <Card className="stat-card" guideId={props.guideId}>
      <span className="stat-label">{props.label}</span>
      <strong>{props.value}</strong>
      <p>{props.detail}</p>
      {props.trend ? <small>{props.trend}</small> : null}
    </Card>
  );
}

function Badge(props: { children: ReactNode; tone?: BadgeTone }): JSX.Element {
  return <span className={`badge ${props.tone ?? "gray"}`}>{props.children}</span>;
}

function Card(props: { children: ReactNode; className?: string; guideId?: string }): JSX.Element {
  return <section className={props.className ? `card ${props.className}` : "card"} data-guide-id={props.guideId}>{props.children}</section>;
}

function ProgressBar(props: { value: number }): JSX.Element {
  return (
    <div className="progress" aria-label={`${props.value}% probability`}>
      <span className="progress-fill" style={{ width: `${props.value}%` }} />
    </div>
  );
}

function OnboardingChecklist(): JSX.Element | null {
  const onboarding = useOnboarding();
  if (onboarding.state.dismissed) {
    return null;
  }
  const { steps, completeCount, allDone } = onboarding;

  return (
    <Card className="onboarding-card" guideId="onboarding">
      <div className="card-heading">
        <div>
          <span className="onboarding-eyebrow"><Sparkles size={13} aria-hidden="true" /> Welcome to Nimbus</span>
          <h3>{allDone ? "You're all set! 🎉" : "Get started in a few clicks"}</h3>
        </div>
        <button className="onboarding-dismiss" type="button" aria-label="Dismiss getting started" onClick={onboarding.dismiss}>×</button>
      </div>

      <div className="onboarding-progress">
        <div className="progress"><span className="progress-fill" style={{ width: `${(completeCount / steps.length) * 100}%` }} /></div>
        <span>{completeCount} of {steps.length}</span>
      </div>

      {allDone ? (
        <p className="onboarding-complete">Your workspace is ready. Ask the assistant anytime — it can guide you or do things for you.</p>
      ) : (
        <div className="onboarding-steps">
          {steps.map((step) => {
            const done = onboarding.state.done.includes(step.key);
            return (
              <div className={done ? "onboarding-step done" : "onboarding-step"} key={step.key}>
                <span className="onboarding-check" aria-hidden="true">{done ? <Check size={14} /> : null}</span>
                <div className="onboarding-step-text">
                  <strong>{step.label}</strong>
                  <span>{step.description}</span>
                </div>
                {done ? (
                  <span className="onboarding-badge">Done</span>
                ) : (
                  <button className="button" type="button" onClick={() => window.__startGuideSession?.(step.goal)}>Show me</button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function DashboardPage(): JSX.Element {
  const { state } = useCrm();
  const { deals, tasks, activities } = state;

  const openPipeline = deals.filter((deal) => deal.stage !== "Won").reduce((sum, deal) => sum + deal.amount, 0);
  const revenueWon = deals.filter((deal) => deal.stage === "Won").reduce((sum, deal) => sum + deal.amount, 0);
  const openTasks = tasks.filter((task) => task.status !== "Done");
  const attentionTasks = tasks.filter((task) => task.status === "Overdue" || task.status === "Due today");

  const pipelineTotals = dealStages.reduce<Record<DealStage, number>>((totals, stage) => {
    totals[stage] = deals.filter((deal) => deal.stage === stage).reduce((sum, deal) => sum + deal.amount, 0);
    return totals;
  }, { Qualified: 0, Proposal: 0, Negotiation: 0, Won: 0 });

  const dashboardTaskGuideIds: Record<string, string> = {
    "Send revised proposal": "dash-task-send-revised-proposal",
    "Schedule discovery call": "dash-task-schedule-discovery-call",
    "Review security questionnaire": "dash-task-review-security-questionnaire"
  };

  const insights = buildDashboardInsights(state);

  return (
    <div className="page">
      <PageHeader eyebrow="Dashboard" title={`Good morning, ${state.profile.name.split(" ")[0]}`} description="Track pipeline health, active work, and recent customer movement." />

      <OnboardingChecklist />

      <Card className="insights-card" guideId="dashboard-insights">
        <div className="card-heading">
          <div>
            <span className="insights-eyebrow">Nimbus AI · insights</span>
            <h3>What needs your attention</h3>
          </div>
          <Badge tone="blue">Live</Badge>
        </div>
        <div className="insights-list">
          {insights.map((insight) => (
            <div className={`insight-row ${insight.tone}`} key={insight.id}>
              <span className="insight-dot" aria-hidden="true" />
              <div>
                <strong>{insight.title}</strong>
                <p>{insight.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="stats-grid">
        <StatCard guideId="dash-stat-open-pipeline" label="Open pipeline" value={formatCompactCurrency(openPipeline)} detail={`Across ${deals.filter((deal) => deal.stage !== "Won").length} active deals`} trend="+14% this month" />
        <StatCard guideId="dash-stat-revenue-won" label="Revenue won" value={formatCompactCurrency(revenueWon)} detail="Closed this quarter" trend="On target" />
        <StatCard guideId="dash-stat-tasks-due" label="Tasks due" value={String(openTasks.length)} detail={`${attentionTasks.length} need attention today`} trend={`${tasks.filter((task) => task.status === "Overdue").length} overdue`} />
        <StatCard guideId="dash-stat-contacts-touched" label="Contacts" value={String(state.contacts.length)} detail="In your workspace" trend="+8 vs previous week" />
      </div>

      <div className="two-column-grid">
        <Card>
          <div className="card-heading">
            <h3>Pipeline by stage</h3>
            <span>Current quarter</span>
          </div>
          <div className="stage-list">
            {dealStages.map((stage) => {
              const count = deals.filter((deal) => deal.stage === stage).length;
              return (
                <div className="stage-row" data-guide-id={`dash-pipeline-stage-${stage.toLowerCase()}`} key={stage}>
                  <div>
                    <strong>{stage}</strong>
                    <span>{count} deal{count === 1 ? "" : "s"}</span>
                  </div>
                  <Badge tone={badgeToneForValue(stage)}>{formatCompactCurrency(pipelineTotals[stage])}</Badge>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <div className="card-heading">
            <h3>Upcoming tasks</h3>
            <span>Next actions</span>
          </div>
          <div className="task-list compact">
            {tasks.slice(0, 3).map((task) => (
              <div className="task-row" data-guide-id={dashboardTaskGuideIds[task.title]} key={task.id}>
                <div>
                  <strong>{task.title}</strong>
                  <span>{task.account} · {task.due}</span>
                </div>
                <Badge tone={badgeToneForValue(task.priority)}>{task.priority}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <div className="card-heading">
          <h3>Recent activity</h3>
          <span>Live workspace feed</span>
        </div>
        <div className="activity-list">
          {activities.map((activity) => (
            <div className="activity-row" key={activity.id}>
              <span className="activity-dot" />
              <p>{activity.text}</p>
              <time>{activity.time}</time>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function deriveContactEmail(name: string, company: string): string {
  const nameSlug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean).join(".");
  const companySlug = company.trim().toLowerCase().split(/\s+/)[0]?.replace(/[^a-z0-9]/g, "") || "example";
  return `${nameSlug || "contact"}@${companySlug}.example`;
}

function buildContactFromDraft(draft: ContactDraft): typeof demoContactInput {
  const name = draft.name?.trim() || demoContactInput.name;
  const company = draft.company?.trim() || demoContactInput.company;
  return {
    name,
    company,
    email: draft.email?.trim() || deriveContactEmail(name, company),
    phone: draft.phone?.trim() || demoContactInput.phone,
    status: draft.status ?? "Lead",
    owner: "Maya",
    lastContact: "Just now"
  };
}

function ContactsPage(): JSX.Element {
  const { state, addContact, updateContact, setContactDraft } = useCrm();
  const { toast } = useToast();
  const loading = useSimulatedLoad("contacts");
  const [isAddContactOpen, setIsAddContactOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ContactStatusFilter>("All statuses");
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [form, setForm] = useState(demoContactInput);
  const selectedContact = state.contacts.find((contact) => contact.id === selectedContactId) ?? null;

  const visibleContacts = state.contacts.filter((contact) => {
    const normalizedSearch = contactSearch.trim().toLowerCase();
    const matchesSearch =
      normalizedSearch.length === 0 ||
      contact.name.toLowerCase().includes(normalizedSearch) ||
      contact.company.toLowerCase().includes(normalizedSearch) ||
      contact.email.toLowerCase().includes(normalizedSearch);
    const matchesStatus = statusFilter === "All statuses" || contact.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const openAddContact = () => {
    // Build the form from any agent-provided draft. Don't clear the draft here —
    // saving (reducer) or cancelling clears it, so this stays idempotent under
    // StrictMode's double-invoke.
    const draft = state.contactDraft;
    setForm(draft && (draft.name || draft.company) ? buildContactFromDraft(draft) : demoContactInput);
    setIsAddContactOpen(true);
  };

  const closeAddContact = () => {
    setIsAddContactOpen(false);
    setContactDraft(null);
  };

  const importDemoContact = () => {
    if (!state.contacts.some((contact) => contact.email === importedContactInput.email)) {
      addContact(importedContactInput);
      toast({ tone: "success", title: "Contact imported", message: `${importedContactInput.name} added to your workspace.` });
    } else {
      toast({ tone: "info", title: "Already imported", message: `${importedContactInput.name} is already in contacts.` });
    }
  };

  const saveContact = () => {
    const trimmedName = form.name.trim();
    if (trimmedName.length === 0) {
      return;
    }
    if (!state.contacts.some((contact) => contact.email === form.email)) {
      addContact({ ...form, name: trimmedName });
      toast({ tone: "success", title: "Contact created", message: `${trimmedName} was added to contacts.` });
    }
    setIsAddContactOpen(false);
    setContactDraft(null);
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Contacts" title="Customer relationships" description="Track contacts, account owners, and recent touchpoints." />

      <div className="page-actions">
        <button className="button" data-guide-id="contacts-import" type="button" onClick={importDemoContact}>Import sample contact</button>
        <button className="button primary" data-guide-id="contacts-add" type="button" onClick={openAddContact}>Add contact</button>
      </div>

      <Card>
        <div className="filter-row">
          <input className="input" data-guide-id="contacts-search" type="search" placeholder="Search by name or company" aria-label="Search by name or company" value={contactSearch} onChange={(event) => setContactSearch(event.target.value)} />
          <select className="select" data-guide-id="contacts-status-filter" value={statusFilter} aria-label="Contact status filter" onChange={(event) => setStatusFilter(event.target.value as ContactStatusFilter)}>
            <option>All statuses</option>
            <option value="Customer">Customers</option>
            <option value="Prospect">Prospects</option>
            <option value="Lead">Leads</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={4} />
        ) : visibleContacts.length === 0 ? (
          <div className="empty-state">
            <strong>No contacts match your filters</strong>
            <p>Try a different search term or clear the status filter.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="crm-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Company</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>Owner</th>
                  <th>Last contact</th>
                </tr>
              </thead>
              <tbody>
                {visibleContacts.map((contact) => (
                  <tr
                    className={selectedContactId === contact.id ? "crm-row selected" : "crm-row"}
                    data-guide-id={contact.guideId}
                    key={contact.id}
                    onClick={() => setSelectedContactId(contact.id)}
                  >
                    <td>{contact.name}</td>
                    <td>{contact.company}</td>
                    <td>{contact.email}</td>
                    <td>{contact.phone}</td>
                    <td><Badge tone={badgeToneForValue(contact.status)}>{contact.status}</Badge></td>
                    <td>{contact.owner}</td>
                    <td>{contact.lastContact}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {isAddContactOpen ? (
        <div className="demo-modal-backdrop" onClick={closeAddContact}>
          <section className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="contact-modal-title" data-guide-id="contact-form-modal" onClick={(event) => event.stopPropagation()}>
            <h3 id="contact-modal-title">Add contact</h3>
            <label>
              <span>Name</span>
              <input className="input" data-guide-id="contact-form-name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
            </label>
            <label>
              <span>Company</span>
              <input className="input" data-guide-id="contact-form-company" value={form.company} onChange={(event) => setForm((current) => ({ ...current, company: event.target.value }))} />
            </label>
            <label>
              <span>Email</span>
              <input className="input" data-guide-id="contact-form-email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} />
            </label>
            <label>
              <span>Phone</span>
              <input className="input" data-guide-id="contact-form-phone" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} />
            </label>
            <label>
              <span>Status</span>
              <select className="select" data-guide-id="contact-form-status" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as ContactStatus }))}>
                <option value="Lead">Lead</option>
                <option value="Prospect">Prospect</option>
                <option value="Customer">Customer</option>
              </select>
            </label>
            <div className="modal-actions">
              <button className="button" type="button" onClick={closeAddContact}>Cancel</button>
              <button className="button primary" data-guide-id="contact-form-save" type="button" onClick={saveContact}>Save contact</button>
            </div>
          </section>
        </div>
      ) : null}

      {selectedContact ? (
        <div className="drawer-backdrop" onClick={() => setSelectedContactId(null)}>
          <aside className="detail-drawer" data-guide-id="contact-detail-drawer" aria-label={`${selectedContact.name} details`} onClick={(event) => event.stopPropagation()}>
            <div className="drawer-header">
              <div className="avatar-chip" aria-hidden="true">{initialsOf(selectedContact.name)}</div>
              <div>
                <h3>{selectedContact.name}</h3>
                <p>{selectedContact.company}</p>
              </div>
              <button className="drawer-close" type="button" aria-label="Close details" onClick={() => setSelectedContactId(null)}>×</button>
            </div>

            <dl className="drawer-fields">
              <div><dt>Email</dt><dd>{selectedContact.email}</dd></div>
              <div><dt>Phone</dt><dd>{selectedContact.phone}</dd></div>
              <div><dt>Owner</dt><dd>{selectedContact.owner}</dd></div>
              <div><dt>Last contact</dt><dd>{selectedContact.lastContact}</dd></div>
            </dl>

            <label className="drawer-inline-field">
              <span>Status</span>
              <select className="select" value={selectedContact.status} onChange={(event) => {
                const nextStatus = event.target.value as ContactStatus;
                updateContact(selectedContact.id, { status: nextStatus });
                toast({ tone: "info", title: "Status updated", message: `${selectedContact.name} is now a ${nextStatus}.` });
              }}>
                <option value="Lead">Lead</option>
                <option value="Prospect">Prospect</option>
                <option value="Customer">Customer</option>
              </select>
            </label>

            <div className="drawer-timeline">
              <span className="drawer-section-label">Recent activity</span>
              <div className="timeline-item"><span className="timeline-dot" /><p>Emailed the Q3 proposal — <time>2 days ago</time></p></div>
              <div className="timeline-item"><span className="timeline-dot" /><p>Logged a discovery call — <time>last week</time></p></div>
              <div className="timeline-item"><span className="timeline-dot" /><p>Added to {selectedContact.company} account — <time>earlier</time></p></div>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function DealsPage(): JSX.Element {
  const { state, addDeal, moveDeal } = useCrm();
  const { toast } = useToast();
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [isNewDealOpen, setIsNewDealOpen] = useState(false);
  const selectedDeal = state.deals.find((deal) => deal.id === selectedDealId) ?? null;
  const dealsByStage = useMemo(
    () => dealStages.map((stage) => ({ stage, deals: state.deals.filter((deal) => deal.stage === stage) })),
    [state.deals]
  );

  const moveSelectedDealToNegotiation = () => {
    if (!selectedDeal) {
      return;
    }
    moveDeal(selectedDeal.id, "Negotiation");
    toast({ tone: "success", title: "Deal moved", message: `${selectedDeal.name} is now in Negotiation.` });
    setSelectedDealId(null);
  };

  const [dealForm, setDealForm] = useState(demoDealInput);

  const openNewDeal = () => {
    setDealForm(demoDealInput);
    setIsNewDealOpen(true);
  };

  const saveDeal = () => {
    if (dealForm.name.trim().length === 0) {
      return;
    }
    if (!state.deals.some((deal) => deal.name === dealForm.name)) {
      addDeal(dealForm);
      toast({ tone: "success", title: "Deal created", message: `${dealForm.name} added to ${dealForm.stage}.` });
    }
    setIsNewDealOpen(false);
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Deals" title="Sales pipeline" description="Review deal stage, ownership, close dates, and probability." />

      <div className="page-actions">
        <button className="button" data-guide-id="deals-pipeline-view" type="button" onClick={() => setSelectedDealId(null)}>Pipeline view</button>
        <button className="button primary" data-guide-id="deals-new" type="button" onClick={openNewDeal}>New deal</button>
      </div>

      <div className="pipeline-board">
        {dealsByStage.map((column) => (
          <section className="pipeline-column" data-guide-id={`deals-stage-${column.stage.toLowerCase()}`} key={column.stage}>
            <div className="pipeline-column-header">
              <h3>{column.stage}</h3>
              <Badge tone={badgeToneForValue(column.stage)}>{column.deals.length}</Badge>
            </div>
            {column.deals.map((deal) => (
              <button className="deal-card" data-guide-id={deal.guideId} key={deal.id} type="button" onClick={() => setSelectedDealId(deal.id)}>
                <div className="deal-title-row">
                  <div>
                    <h4>{deal.name}</h4>
                    <span>{deal.company}</span>
                  </div>
                  <strong>{formatCurrency(deal.amount)}</strong>
                </div>
                <dl>
                  <div>
                    <dt>Owner</dt>
                    <dd>{deal.owner}</dd>
                  </div>
                  <div>
                    <dt>Close</dt>
                    <dd>{deal.closeDate}</dd>
                  </div>
                </dl>
                <div className="deal-progress-row">
                  <span>{deal.probability}% probability</span>
                  <ProgressBar value={deal.probability} />
                </div>
              </button>
            ))}
          </section>
        ))}
      </div>

      {selectedDeal ? (
        <aside className="deal-detail-panel" data-guide-id="deal-detail-panel" aria-label={`${selectedDeal.name} details`}>
          <div>
            <span>Selected deal</span>
            <h3>{selectedDeal.name}</h3>
            <p>{selectedDeal.company}</p>
          </div>
          <dl>
            <div>
              <dt>Current stage</dt>
              <dd>{selectedDeal.stage}</dd>
            </div>
            <div>
              <dt>Owner</dt>
              <dd>{selectedDeal.owner}</dd>
            </div>
          </dl>
          <div className="modal-actions">
            <button className="button" type="button" onClick={() => setSelectedDealId(null)}>Close</button>
            <button
              className="button primary"
              data-guide-id="deal-detail-move-negotiation"
              disabled={selectedDeal.stage === "Negotiation"}
              type="button"
              onClick={moveSelectedDealToNegotiation}
            >
              Move to Negotiation
            </button>
          </div>
        </aside>
      ) : null}

      {isNewDealOpen ? (
        <div className="demo-modal-backdrop" onClick={() => setIsNewDealOpen(false)}>
          <section className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="deal-modal-title" data-guide-id="deal-form-modal" onClick={(event) => event.stopPropagation()}>
            <h3 id="deal-modal-title">New deal</h3>
            <label>
              <span>Name</span>
              <input className="input" data-guide-id="deal-form-name" value={dealForm.name} onChange={(event) => setDealForm((current) => ({ ...current, name: event.target.value }))} />
            </label>
            <label>
              <span>Company</span>
              <input className="input" data-guide-id="deal-form-company" value={dealForm.company} onChange={(event) => setDealForm((current) => ({ ...current, company: event.target.value }))} />
            </label>
            <label>
              <span>Value (USD)</span>
              <input className="input" data-guide-id="deal-form-value" type="number" min={0} step={1000} value={dealForm.amount} onChange={(event) => setDealForm((current) => ({ ...current, amount: Number(event.target.value) || 0 }))} />
            </label>
            <label>
              <span>Stage</span>
              <select className="select" data-guide-id="deal-form-stage" value={dealForm.stage} onChange={(event) => setDealForm((current) => ({ ...current, stage: event.target.value as DealStage }))}>
                {dealStages.map((stage) => (
                  <option key={stage} value={stage}>{stage}</option>
                ))}
              </select>
            </label>
            <div className="modal-actions">
              <button className="button" type="button" onClick={() => setIsNewDealOpen(false)}>Cancel</button>
              <button className="button primary" data-guide-id="deal-form-save" type="button" onClick={saveDeal}>
                Save deal
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function TasksPage(): JSX.Element {
  const { state, addTask, completeTask, snoozeTask } = useCrm();
  const { toast } = useToast();
  const loading = useSimulatedLoad("tasks");
  const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);
  const [taskForm, setTaskForm] = useState(demoTaskInput);

  const openNewTask = () => {
    setTaskForm(demoTaskInput);
    setIsNewTaskOpen(true);
  };

  const saveTask = () => {
    if (taskForm.title.trim().length === 0) {
      return;
    }
    if (!state.tasks.some((task) => task.title === taskForm.title)) {
      addTask(taskForm);
      toast({ tone: "success", title: "Task created", message: taskForm.title });
    }
    setIsNewTaskOpen(false);
  };

  const markDone = (id: string, title: string) => {
    completeTask(id);
    toast({ tone: "success", title: "Task completed", message: title });
  };

  const snooze = (id: string, title: string) => {
    snoozeTask(id);
    toast({ tone: "info", title: "Task snoozed", message: `${title} moved to tomorrow.` });
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Tasks" title="Team follow-ups" description="Coordinate next actions across accounts and opportunities." />

      <div className="page-actions">
        <button className="button" data-guide-id="tasks-calendar" type="button">Calendar</button>
        <button className="button primary" data-guide-id="tasks-new" type="button" onClick={openNewTask}>New task</button>
      </div>

      <Card>
        {loading ? (
          <TableSkeleton rows={4} />
        ) : (
        <div className="table-wrap">
          <table className="crm-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Account</th>
                <th>Owner</th>
                <th>Due</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {state.tasks.map((task) => (
                <tr data-guide-id={task.guideId} key={task.id}>
                  <td>{task.title}</td>
                  <td>{task.account}</td>
                  <td>{task.owner}</td>
                  <td>{task.due}</td>
                  <td><Badge tone={badgeToneForValue(task.priority)}>{task.priority}</Badge></td>
                  <td><Badge tone={badgeToneForValue(task.status)}>{task.status}</Badge></td>
                  <td>
                    <div className="row-actions">
                      <button className="button table-action" type="button" disabled={task.status === "Done"} onClick={() => markDone(task.id, task.title)}>
                        Mark done
                      </button>
                      {task.status === "Overdue" || task.status === "Due today" ? (
                        <button className="button table-action ghost" type="button" onClick={() => snooze(task.id, task.title)}>
                          Snooze
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </Card>

      <Card>
        <div className="card-heading">
          <h3>Focus for today</h3>
          <span>Recommended follow-ups</span>
        </div>
        <ul className="focus-list">
          {state.tasks.filter((task) => task.status !== "Done").slice(0, 3).map((task) => (
            <li key={task.id}>{task.title} for {task.account}.</li>
          ))}
        </ul>
      </Card>

      {isNewTaskOpen ? (
        <div className="demo-modal-backdrop" onClick={() => setIsNewTaskOpen(false)}>
          <section className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title" data-guide-id="task-form-modal" onClick={(event) => event.stopPropagation()}>
            <h3 id="task-modal-title">New task</h3>
            <label>
              <span>Task</span>
              <input className="input" data-guide-id="task-form-title" value={taskForm.title} onChange={(event) => setTaskForm((current) => ({ ...current, title: event.target.value }))} />
            </label>
            <label>
              <span>Account</span>
              <input className="input" data-guide-id="task-form-account" value={taskForm.account} onChange={(event) => setTaskForm((current) => ({ ...current, account: event.target.value }))} />
            </label>
            <label>
              <span>Due</span>
              <input className="input" data-guide-id="task-form-due" value={taskForm.due} onChange={(event) => setTaskForm((current) => ({ ...current, due: event.target.value }))} />
            </label>
            <label>
              <span>Priority</span>
              <select className="select" data-guide-id="task-form-priority" value={taskForm.priority} onChange={(event) => setTaskForm((current) => ({ ...current, priority: event.target.value as TaskPriority }))}>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>
            <div className="modal-actions">
              <button className="button" type="button" onClick={() => setIsNewTaskOpen(false)}>Cancel</button>
              <button className="button primary" data-guide-id="task-form-save" type="button" onClick={saveTask}>Save task</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function ReportsPage(): JSX.Element {
  const { state } = useCrm();
  const [reportType, setReportType] = useState("Pipeline report");
  const [dateRange, setDateRange] = useState("This quarter");
  const [team, setTeam] = useState("All sales reps");
  const [generatedReport, setGeneratedReport] = useState("No report generated yet.");
  const [isGenerating, setIsGenerating] = useState(false);

  const openDeals = state.deals.filter((deal) => deal.stage !== "Won");
  const weightedForecast = state.deals.reduce((sum, deal) => sum + (deal.amount * deal.probability) / 100, 0);
  const averageDealSize = openDeals.length > 0 ? openDeals.reduce((sum, deal) => sum + deal.amount, 0) / openDeals.length : 0;

  const generateReport = () => {
    if (isGenerating) {
      return;
    }
    setIsGenerating(true);
    window.setTimeout(() => {
      setGeneratedReport(`${reportType} generated for ${team.toLowerCase()} across ${dateRange.toLowerCase()}.`);
      setIsGenerating(false);
    }, 750);
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Reports" title="Sales performance" description="Inspect pipeline, forecast, and activity summaries." />

      <Card>
        <div className="report-controls">
          <label>
            <span>Report type</span>
            <select className="select" data-guide-id="reports-type" value={reportType} onChange={(event) => setReportType(event.target.value)}>
              <option>Pipeline report</option>
              <option>Activity report</option>
              <option>Forecast report</option>
            </select>
          </label>
          <label>
            <span>Date range</span>
            <select className="select" data-guide-id="reports-date-range" value={dateRange} onChange={(event) => setDateRange(event.target.value)}>
              <option>This quarter</option>
              <option>This month</option>
              <option>Last 30 days</option>
            </select>
          </label>
          <label>
            <span>Team</span>
            <select className="select" data-guide-id="reports-team" value={team} onChange={(event) => setTeam(event.target.value)}>
              <option>All sales reps</option>
              <option>Maya’s team</option>
              <option>Enterprise team</option>
            </select>
          </label>
          <button className="button primary" data-guide-id="reports-generate" type="button" onClick={generateReport} disabled={isGenerating}>
            {isGenerating ? <><span className="button-spinner" aria-hidden="true" />Generating…</> : "Generate report"}
          </button>
        </div>
      </Card>

      <div className="stats-grid report-stats">
        <StatCard guideId="reports-forecasted-revenue" label="Forecasted revenue" value={formatCompactCurrency(weightedForecast)} detail="Weighted by probability" />
        <StatCard guideId="reports-average-deal-size" label="Average deal size" value={formatCompactCurrency(averageDealSize)} detail="Across open pipeline" />
        <StatCard guideId="reports-win-rate" label="Win rate" value={team === "Enterprise team" ? "36%" : "31%"} detail="Trailing 90 days" />
      </div>

      <Card guideId="reports-generated-summary">
        <div className="card-heading">
          <h3>Generated summary</h3>
          <span>Updates when the report runs</span>
        </div>
        <p className="report-summary">{generatedReport}</p>
      </Card>

      <Card>
        <div className="card-heading">
          <h3>Pipeline trend</h3>
          <span>Last eight weeks</span>
        </div>
        <div className="bar-chart" data-guide-id="reports-pipeline-trend" aria-label="Pipeline trend chart">
          {reportBars.map((height, index) => (
            <span key={height + index} style={{ height: `${height}%` }} />
          ))}
        </div>
      </Card>
    </div>
  );
}

const adoptionNumberFormat = new Intl.NumberFormat("en-US");
function fmtNum(value: number): string {
  return adoptionNumberFormat.format(Math.round(value));
}
function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}
function signedPct(value: number): string {
  const rounded = Math.round(value * 100);
  return `${rounded >= 0 ? "+" : ""}${rounded}%`;
}

function AdoptionPage(): JSX.Element {
  const { state } = useGuideAnalytics();
  const summary = summarize(state);
  const flows = flowsByVolume(state);
  const questions = topQuestions(state);
  const maxDaily = Math.max(...state.dailyRuns, 1);
  const maxQuestion = Math.max(...questions.map((question) => question.count), 1);

  return (
    <div className="page">
      <div className="adoption-header">
        <PageHeader eyebrow="Nimbus AI · Admin" title="Adoption analytics" description="How your team is adopting the in-app AI guide across the workspace." />
        <span className="live-pill">
          <span className="live-dot" aria-hidden="true" />
          Live{state.liveEvents > 0 ? ` · ${state.liveEvents} this session` : ""}
        </span>
      </div>

      <div className="stats-grid">
        <StatCard guideId="adoption-stat-runs" label="Walkthroughs run" value={fmtNum(summary.totalStarts)} detail="Last 30 days" trend={`${signedPct(summary.weekOverWeek)} WoW`} />
        <StatCard guideId="adoption-stat-completion" label="Completion rate" value={pct(summary.completionRate)} detail={`${fmtNum(summary.totalCompletes)} tasks finished`} trend="Live" />
        <StatCard guideId="adoption-stat-hours" label="Hours saved" value={fmtNum(summary.hoursSaved)} detail="Est. support + search time" trend="This quarter" />
        <StatCard guideId="adoption-stat-tickets" label="Tickets deflected" value={fmtNum(summary.ticketsDeflected)} detail="Self-served via the guide" trend={`${fmtNum(summary.activeUsers)} active users`} />
      </div>

      <div className="two-column-grid">
        <Card>
          <div className="card-heading">
            <h3>Adoption trend</h3>
            <span>Walkthroughs · last 14 days</span>
          </div>
          <div className="bar-chart" data-guide-id="adoption-trend" aria-label="Adoption trend chart">
            {state.dailyRuns.map((value, index) => (
              <span key={index} style={{ height: `${Math.max(6, (value / maxDaily) * 100)}%` }} />
            ))}
          </div>
        </Card>

        <Card>
          <div className="card-heading">
            <h3>Coach vs Autopilot</h3>
            <Zap size={16} aria-hidden="true" />
          </div>
          <div className="autopilot-share">
            <strong>{pct(summary.autopilotShare)}</strong>
            <span>of walkthroughs run on autopilot</span>
          </div>
          <div className="split-bar" aria-hidden="true">
            <span className="split-seg coach" style={{ width: `${(1 - summary.autopilotShare) * 100}%` }} />
            <span className="split-seg autopilot" style={{ width: `${summary.autopilotShare * 100}%` }} />
          </div>
          <div className="split-legend">
            <span><i className="split-dot coach" />Coach {pct(1 - summary.autopilotShare)}</span>
            <span><i className="split-dot autopilot" />Autopilot {pct(summary.autopilotShare)}</span>
          </div>
        </Card>
      </div>

      <Card>
        <div className="card-heading">
          <h3>Guide performance</h3>
          <span>Completion by task</span>
        </div>
        <div className="perf-list">
          {flows.map((flow) => {
            const rate = flow.starts > 0 ? flow.completes / flow.starts : 0;
            const autopilotRate = flow.starts > 0 ? flow.autopilotStarts / flow.starts : 0;
            return (
              <div className="perf-row" key={flow.goal}>
                <div className="perf-main">
                  <strong>{flow.label}</strong>
                  <span>{flow.route} · {fmtNum(flow.starts)} runs</span>
                </div>
                <div className="perf-metric">
                  <div className="progress"><span className="progress-fill" style={{ width: `${rate * 100}%` }} /></div>
                  <span className="perf-rate">{pct(rate)}</span>
                </div>
                <Badge tone="blue">{pct(autopilotRate)} auto</Badge>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="card-heading">
          <h3>Top questions users ask</h3>
          <span>Surfaced by the AI guide</span>
        </div>
        <div className="question-list">
          {questions.map((question) => (
            <div className="question-row" key={question.text}>
              <p>{question.text}</p>
              <div className="question-bar"><span style={{ width: `${(question.count / maxQuestion) * 100}%` }} /></div>
              <span className="question-count">{fmtNum(question.count)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function SettingsPage(): JSX.Element {
  const [activeTab, setActiveTab] = useState("Profile");
  const tabs = [
    { label: "Profile", guideId: "settings-tab-profile" },
    { label: "Team", guideId: "settings-tab-team" },
    { label: "Notifications", guideId: "settings-tab-notifications" },
    { label: "Integrations", guideId: "settings-tab-integrations" }
  ];

  return (
    <div className="page">
      <PageHeader eyebrow="Settings" title="Workspace settings" description="Manage profile, team, notifications, and connected tools." />

      <div className="settings-layout">
        <div className="settings-tabs" role="tablist" aria-label="Settings sections">
          {tabs.map((tab) => (
            <button
              aria-selected={activeTab === tab.label}
              className={activeTab === tab.label ? "settings-tab active" : "settings-tab"}
              data-guide-id={tab.guideId}
              key={tab.label}
              onClick={() => setActiveTab(tab.label)}
              role="tab"
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Card className="settings-panel">
          {activeTab === "Profile" ? <ProfileSettings /> : null}
          {activeTab === "Team" ? <TeamSettings /> : null}
          {activeTab === "Notifications" ? <NotificationSettings /> : null}
          {activeTab === "Integrations" ? <IntegrationSettings /> : null}
        </Card>
      </div>
    </div>
  );
}

function ProfileSettings(): JSX.Element {
  const { state, updateProfile } = useCrm();
  const { toast } = useToast();
  const [name, setName] = useState(state.profile.name);
  const [email, setEmail] = useState(state.profile.email);
  const [timezone, setTimezone] = useState(state.profile.timezone);
  const [saveMessage, setSaveMessage] = useState("");

  const saveProfile = () => {
    updateProfile({ name: name.trim() || state.profile.name, email, timezone });
    setSaveMessage("Profile saved.");
    toast({ tone: "success", title: "Profile saved", message: "Your profile changes were saved." });
  };

  return (
    <div className="settings-content">
      <h3>Profile</h3>
      <label>
        <span>Name</span>
        <input className="input" data-guide-id="settings-profile-name" value={name} onChange={(event) => { setName(event.target.value); setSaveMessage(""); }} />
      </label>
      <label>
        <span>Email</span>
        <input className="input" data-guide-id="settings-profile-email" value={email} onChange={(event) => { setEmail(event.target.value); setSaveMessage(""); }} />
      </label>
      <label>
        <span>Timezone</span>
        <select className="select" data-guide-id="settings-profile-timezone" value={timezone} onChange={(event) => { setTimezone(event.target.value); setSaveMessage(""); }}>
          <option>Pacific Time</option>
          <option>Mountain Time</option>
          <option>Central Time</option>
          <option>Eastern Time</option>
        </select>
      </label>
      <button className="button primary" data-guide-id="settings-save-profile" type="button" onClick={saveProfile}>Save profile</button>
      {saveMessage.length > 0 ? <p className="settings-save-message" role="status">{saveMessage}</p> : null}
    </div>
  );
}

function TeamSettings(): JSX.Element {
  const { state, inviteTeammate } = useCrm();
  const { toast } = useToast();

  const invite = () => {
    if (state.team.some((member) => member.name === "Noah Kim")) {
      toast({ tone: "info", title: "Already on the team", message: "Noah Kim is already a member." });
      return;
    }
    inviteTeammate({ name: "Noah Kim", role: "Sales" });
    toast({ tone: "success", title: "Invite sent", message: "Noah Kim was invited to the workspace." });
  };

  return (
    <div className="settings-content">
      <h3>Team</h3>
      <div className="member-list">
        {state.team.map((member) => (
          <div className="member-row" data-guide-id={member.guideId} key={member.guideId}>
            <span>{member.name}</span>
            <Badge tone="gray">{member.role}</Badge>
          </div>
        ))}
      </div>
      <button className="button" data-guide-id="settings-invite-teammate" type="button" onClick={invite}>Invite teammate</button>
    </div>
  );
}

function NotificationSettings(): JSX.Element {
  const { state, toggleNotification } = useCrm();
  const { toast } = useToast();
  const [saveMessage, setSaveMessage] = useState("");

  return (
    <div className="settings-content">
      <h3>Notifications</h3>
      <div className="toggle-list">
        {state.notificationSettings.map((setting) => (
          <button
            aria-pressed={setting.enabled}
            className="toggle-row"
            data-guide-id={setting.guideId}
            key={setting.label}
            type="button"
            onClick={() => {
              toggleNotification(setting.guideId);
              setSaveMessage("");
            }}
          >
            <span>{setting.label}</span>
            <Badge tone={setting.enabled ? "green" : "gray"}>{setting.enabled ? "On" : "Off"}</Badge>
          </button>
        ))}
      </div>
      <button
        className="button primary"
        data-guide-id="settings-save-notifications"
        type="button"
        onClick={() => {
          setSaveMessage("Notification preferences saved.");
          toast({ tone: "success", title: "Preferences saved", message: "Your notification settings were updated." });
        }}
      >
        Save notification preferences
      </button>
      {saveMessage.length > 0 ? <p className="settings-save-message" role="status">{saveMessage}</p> : null}
    </div>
  );
}

function IntegrationSettings(): JSX.Element {
  const { state, activateIntegration } = useCrm();
  const { toast } = useToast();

  const handleIntegrationAction = (name: string, status: string) => {
    if (status === "Connected") {
      toast({ tone: "info", title: `${name} settings`, message: `Managing your ${name} connection.` });
      return;
    }
    activateIntegration(name);
    toast({ tone: "success", title: `${name} connected`, message: `${name} is now syncing with Nimbus.` });
  };

  return (
    <div className="settings-content">
      <h3>Integrations</h3>
      <div className="integration-grid">
        {state.integrations.map((integration) => (
          <div className="integration-card" data-guide-id={integration.guideId} key={integration.name}>
            <div>
              <strong>{integration.name}</strong>
              <p>{integration.status === "Connected" ? "Syncing CRM activity into the workspace." : "Available for guided setup in this demo."}</p>
            </div>
            <Badge tone={integration.status === "Connected" ? "green" : "gray"}>{integration.status}</Badge>
            <button className="button" data-guide-id={integration.actionGuideId} type="button" onClick={() => handleIntegrationAction(integration.name, integration.status)}>{integration.actionLabel}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
