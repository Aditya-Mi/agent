import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { JSX } from "react";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, CheckSquare, Handshake, LayoutDashboard, Search, Settings, Users } from "lucide-react";
import { GuideWidget } from "./GuideWidget";
import type { GuideBrain, GuideSessionState } from "./guideEngine";
import { GuideOverlay } from "./guideOverlay";
import { createLlmGuideBrain } from "./llmGuideBrain";
import { createScriptedGuideBrain } from "./scriptedGuideBrain";
import { guideOptions } from "./guideCatalog";
import { collectGuideSnapshot } from "./guideSnapshot";
import { useGuideEngine } from "./useGuideEngine";

declare global {
  interface Window {
    __collectGuideSnapshot?: typeof collectGuideSnapshot;
    __setGuideBrain?: (brain: GuideBrain) => void;
    __startGuideSession?: (goal: string) => void;
    __stopGuideSession?: () => void;
    __getGuideSessionState?: () => GuideSessionState;
  }
}

type ContactStatus = "Customer" | "Prospect" | "Lead";
type DealStage = "Qualified" | "Proposal" | "Negotiation" | "Won";
type TaskPriority = "High" | "Medium" | "Low";
type TaskStatus = "Open" | "Due today" | "Overdue" | "Done";
type ContactStatusFilter = ContactStatus | "All statuses";
type IntegrationStatus = "Connected" | "Not connected";

type Contact = {
  name: string;
  company: string;
  email: string;
  phone: string;
  status: ContactStatus;
  owner: string;
  lastContact: string;
  guideId: string;
};

type Deal = {
  name: string;
  company: string;
  value: string;
  stage: DealStage;
  owner: string;
  probability: number;
  closeDate: string;
  guideId: string;
};

type Task = {
  title: string;
  account: string;
  owner: string;
  due: string;
  priority: TaskPriority;
  status: TaskStatus;
  guideId: string;
};

type Activity = {
  text: string;
  time: string;
};

type BadgeTone = "blue" | "green" | "amber" | "red" | "gray";

type RouteMeta = {
  title: string;
  description: string;
};

type NotificationSetting = {
  label: string;
  guideId: string;
  enabled: boolean;
};

type SeededDemoItem = {
  label: string;
  value: string;
  detail: string;
  guideId: string;
};

const initialNotificationSettings: NotificationSetting[] = [
  { label: "Weekly summary email", guideId: "notifications-weekly-summary-toggle", enabled: true },
  { label: "Deal stage changes", guideId: "notifications-deal-stage-changes-toggle", enabled: true },
  { label: "Overdue task reminders", guideId: "notifications-overdue-task-reminders-toggle", enabled: true },
  { label: "Proposal viewed alerts", guideId: "notifications-proposal-viewed-toggle", enabled: true },
  { label: "High-value deal alerts", guideId: "notifications-high-value-deal-toggle", enabled: false }
];

const contacts: Contact[] = [
  { name: "Sarah Chen", company: "Acme Corp", email: "sarah.chen@acme.example", phone: "(415) 555-0188", status: "Customer", owner: "Maya", lastContact: "Today", guideId: "contact-sarah-chen" },
  { name: "Jordan Lee", company: "Northstar Labs", email: "jordan@northstar.example", phone: "(212) 555-0142", status: "Prospect", owner: "Owen", lastContact: "Yesterday", guideId: "contact-jordan-lee" },
  { name: "Priya Shah", company: "HelioWorks", email: "priya@helioworks.example", phone: "(650) 555-0109", status: "Lead", owner: "Maya", lastContact: "3 days ago", guideId: "contact-priya-shah" },
  { name: "Marco Rivera", company: "Bluebird Health", email: "marco@bluebird.example", phone: "(312) 555-0161", status: "Customer", owner: "Ava", lastContact: "Last week", guideId: "contact-marco-rivera" }
];

const demoContact: Contact = {
  name: "Riley Novak",
  company: "Atlas Foods",
  email: "riley.novak@atlas.example",
  phone: "(503) 555-0194",
  status: "Lead",
  owner: "Maya",
  lastContact: "Just now",
  guideId: "contact-riley-novak"
};
const importedContact: Contact = {
  name: "Nina Park",
  company: "Evergreen Solar",
  email: "nina@evergreen.example",
  phone: "(206) 555-0182",
  status: "Prospect",
  owner: "Owen",
  lastContact: "Imported now",
  guideId: "contact-nina-park"
};

const deals: Deal[] = [
  { name: "Acme expansion", company: "Acme Corp", value: "$84,000", stage: "Negotiation", owner: "Maya", probability: 72, closeDate: "Jul 18", guideId: "deal-acme-expansion" },
  { name: "Northstar pilot", company: "Northstar Labs", value: "$32,000", stage: "Proposal", owner: "Owen", probability: 48, closeDate: "Jul 24", guideId: "deal-northstar-pilot" },
  { name: "HelioWorks rollout", company: "HelioWorks", value: "$118,000", stage: "Qualified", owner: "Maya", probability: 35, closeDate: "Aug 02", guideId: "deal-helioworks-rollout" },
  { name: "Bluebird renewal", company: "Bluebird Health", value: "$56,000", stage: "Won", owner: "Ava", probability: 100, closeDate: "Closed", guideId: "deal-bluebird-renewal" }
];

const demoDeal: Deal = {
  name: "Evergreen Solar expansion",
  company: "Evergreen Solar",
  value: "$64,000",
  stage: "Qualified",
  owner: "Maya",
  probability: 28,
  closeDate: "Aug 18",
  guideId: "deal-evergreen-solar-expansion"
};

const tasks: Task[] = [
  { title: "Send revised proposal", account: "Acme Corp", owner: "Maya", due: "Today", priority: "High", status: "Due today", guideId: "task-send-revised-proposal" },
  { title: "Schedule discovery call", account: "HelioWorks", owner: "Maya", due: "Tomorrow", priority: "Medium", status: "Open", guideId: "task-schedule-discovery-call" },
  { title: "Review security questionnaire", account: "Northstar Labs", owner: "Owen", due: "Yesterday", priority: "High", status: "Overdue", guideId: "task-review-security-questionnaire" },
  { title: "Confirm renewal paperwork", account: "Bluebird Health", owner: "Ava", due: "Friday", priority: "Low", status: "Open", guideId: "task-confirm-renewal-paperwork" }
];

const demoTask: Task = {
  title: "Call Riley Novak",
  account: "Atlas Foods",
  owner: "Maya",
  due: "Today",
  priority: "Medium",
  status: "Open",
  guideId: "task-call-riley-novak"
};

const activities: Activity[] = [
  { text: "Sarah Chen opened the Q3 expansion proposal.", time: "8 min ago" },
  { text: "Maya moved Acme expansion to Negotiation.", time: "22 min ago" },
  { text: "Northstar Labs requested security review.", time: "1 hr ago" },
  { text: "Bluebird Health renewal marked as won.", time: "Yesterday" }
];

const dealStages: DealStage[] = ["Qualified", "Proposal", "Negotiation", "Won"];
const pipelineTotals: Record<DealStage, string> = {
  Qualified: "$118K",
  Proposal: "$32K",
  Negotiation: "$84K",
  Won: "$56K"
};

const routeMeta: Record<string, RouteMeta> = {
  "/": { title: "Dashboard", description: "Track pipeline health and recent movement." },
  "/contacts": { title: "Contacts", description: "Manage customer relationships and touchpoints." },
  "/deals": { title: "Deals", description: "Review deal stages, ownership, and close dates." },
  "/tasks": { title: "Tasks", description: "Coordinate follow-ups across accounts." },
  "/reports": { title: "Reports", description: "Inspect forecast and pipeline performance." },
  "/settings": { title: "Settings", description: "Manage workspace profile, team, and tools." }
};

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true, guideId: "sidebar-dashboard" },
  { to: "/contacts", label: "Contacts", icon: Users, guideId: "sidebar-contacts" },
  { to: "/deals", label: "Deals", icon: Handshake, guideId: "sidebar-deals" },
  { to: "/tasks", label: "Tasks", icon: CheckSquare, guideId: "sidebar-tasks" },
  { to: "/reports", label: "Reports", icon: BarChart3, guideId: "sidebar-reports" },
  { to: "/settings", label: "Settings", icon: Settings, guideId: "sidebar-settings" }
];

const reportBars = [48, 64, 42, 76, 58, 86, 72, 94];

const seededDemoItems: SeededDemoItem[] = [
  {
    label: "Hero flow",
    value: "Turn off weekly summary emails",
    detail: "Settings → Notifications → Save preference",
    guideId: "seeded-demo-weekly-summary"
  },
  {
    label: "Contact seed",
    value: "Riley Novak at Atlas Foods",
    detail: "Prefilled modal proves guided save actions",
    guideId: "seeded-demo-riley-novak"
  },
  {
    label: "Pipeline seed",
    value: "HelioWorks rollout",
    detail: "Qualified deal ready to move to Negotiation",
    guideId: "seeded-demo-helioworks"
  }
];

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

function App(): JSX.Element {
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
  const resetDemo = useCallback(() => {
    guide.stop();
    setDemoResetKey((currentKey) => currentKey + 1);
  }, [guide.stop]);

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
      <AppShell key={demoResetKey} onResetDemo={resetDemo}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route path="/deals" element={<DealsPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/reports" element={<ReportsPage />} />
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
        allowInteractionWithin=".guide-widget, .reset-demo-button"
      />
    </BrowserRouter>
  );
}

function AppShell(props: { children: ReactNode; onResetDemo: () => void }): JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const meta = routeMeta[location.pathname] ?? routeMeta["/"];
  const resetDemo = () => {
    navigate("/", { replace: true });
    props.onResetDemo();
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
            <label className="search-box">
              <Search size={17} aria-hidden="true" />
              <input data-guide-id="top-search" type="search" placeholder="Search contacts, deals, tasks" aria-label="Search contacts, deals, tasks" />
            </label>
            <button className="button ghost reset-demo-button" data-guide-id="demo-reset" type="button" onClick={resetDemo}>
              Reset demo
            </button>
            <span className="user-pill" data-guide-id="user-menu">Maya Patel</span>
          </div>
        </header>
        {props.children}
      </main>
    </div>
  );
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

function DashboardPage(): JSX.Element {
  const dashboardTaskGuideIds: Record<string, string> = {
    "Send revised proposal": "dash-task-send-revised-proposal",
    "Schedule discovery call": "dash-task-schedule-discovery-call",
    "Review security questionnaire": "dash-task-review-security-questionnaire"
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Dashboard" title="Good morning, Maya" description="Track pipeline health, active work, and recent customer movement." />

      <Card className="seeded-demo-card">
        <div className="card-heading">
          <div>
            <span>Seeded fake data</span>
            <h3>Presentation-ready scenarios</h3>
          </div>
          <Badge tone="blue">Demo</Badge>
        </div>
        <div className="seeded-demo-grid">
          {seededDemoItems.map((item) => (
            <div className="seeded-demo-item" data-guide-id={item.guideId} key={item.guideId}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
              <p>{item.detail}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="app-capabilities-card" guideId="dashboard-guide-capabilities">
        <div className="card-heading">
          <div>
            <span>Guide-ready CRM actions</span>
            <h3>Ask the agent how or where to do any of these</h3>
          </div>
          <Badge tone="green">Live guides</Badge>
        </div>
        <div className="capability-grid">
          {guideOptions.map((option) => (
            <div className="capability-card" data-guide-id={`dashboard-guide-${option.key}`} key={option.key}>
              <span>{option.route}</span>
              <strong>{option.label}</strong>
              <p>{option.detail}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="stats-grid">
        <StatCard guideId="dash-stat-open-pipeline" label="Open pipeline" value="$290K" detail="Across 12 active deals" trend="+14% this month" />
        <StatCard guideId="dash-stat-revenue-won" label="Revenue won" value="$56K" detail="Bluebird renewal closed" trend="On target" />
        <StatCard guideId="dash-stat-tasks-due" label="Tasks due" value="7" detail="3 need attention today" trend="2 overdue" />
        <StatCard guideId="dash-stat-contacts-touched" label="Contacts touched" value="34" detail="Last 7 days" trend="+8 vs previous week" />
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
                    <span>{count} deal</span>
                  </div>
                  <Badge tone={badgeToneForValue(stage)}>{pipelineTotals[stage]}</Badge>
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
              <div className="task-row" data-guide-id={dashboardTaskGuideIds[task.title]} key={task.title}>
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
            <div className="activity-row" key={activity.text}>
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

function ContactsPage(): JSX.Element {
  const [contactRows, setContactRows] = useState(contacts);
  const [isAddContactOpen, setIsAddContactOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ContactStatusFilter>("All statuses");
  const visibleContacts = contactRows.filter((contact) => {
    const normalizedSearch = contactSearch.trim().toLowerCase();
    const matchesSearch =
      normalizedSearch.length === 0 ||
      contact.name.toLowerCase().includes(normalizedSearch) ||
      contact.company.toLowerCase().includes(normalizedSearch) ||
      contact.email.toLowerCase().includes(normalizedSearch);
    const matchesStatus = statusFilter === "All statuses" || contact.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const importDemoContact = () => {
    setContactRows((currentContacts) =>
      currentContacts.some((contact) => contact.guideId === importedContact.guideId)
        ? currentContacts
        : [importedContact, ...currentContacts]
    );
  };

  const saveDemoContact = () => {
    setContactRows((currentContacts) =>
      currentContacts.some((contact) => contact.guideId === demoContact.guideId)
        ? currentContacts
        : [demoContact, ...currentContacts]
    );
    setIsAddContactOpen(false);
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Contacts" title="Customer relationships" description="Track contacts, account owners, and recent touchpoints." />

      <div className="page-actions">
        <button className="button" data-guide-id="contacts-import" type="button" onClick={importDemoContact}>Import sample contact</button>
        <button className="button primary" data-guide-id="contacts-add" type="button" onClick={() => setIsAddContactOpen(true)}>Add contact</button>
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
                <tr data-guide-id={contact.guideId} key={contact.email}>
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
      </Card>

      {isAddContactOpen ? (
        <div className="demo-modal-backdrop">
          <section className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="contact-modal-title" data-guide-id="contact-form-modal">
            <h3 id="contact-modal-title">Add contact</h3>
            <label>
              <span>Name</span>
              <input className="input" data-guide-id="contact-form-name" readOnly value={demoContact.name} />
            </label>
            <label>
              <span>Company</span>
              <input className="input" data-guide-id="contact-form-company" readOnly value={demoContact.company} />
            </label>
            <label>
              <span>Email</span>
              <input className="input" data-guide-id="contact-form-email" readOnly value={demoContact.email} />
            </label>
            <label>
              <span>Phone</span>
              <input className="input" data-guide-id="contact-form-phone" readOnly value={demoContact.phone} />
            </label>
            <div className="modal-actions">
              <button className="button" type="button" onClick={() => setIsAddContactOpen(false)}>Cancel</button>
              <button className="button primary" data-guide-id="contact-form-save" type="button" onClick={saveDemoContact}>Save contact</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function DealsPage(): JSX.Element {
  const [pipelineDeals, setPipelineDeals] = useState(deals);
  const [selectedDealName, setSelectedDealName] = useState<string | null>(null);
  const [isNewDealOpen, setIsNewDealOpen] = useState(false);
  const selectedDeal = pipelineDeals.find((deal) => deal.name === selectedDealName) ?? null;
  const dealsByStage = useMemo(
    () => dealStages.map((stage) => ({ stage, deals: pipelineDeals.filter((deal) => deal.stage === stage) })),
    [pipelineDeals]
  );

  const moveSelectedDealToNegotiation = () => {
    if (!selectedDeal) {
      return;
    }

    setPipelineDeals((currentDeals) =>
      currentDeals.map((deal) =>
        deal.name === selectedDeal.name ? { ...deal, stage: "Negotiation", probability: Math.max(deal.probability, 72) } : deal
      )
    );
    setSelectedDealName(null);
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Deals" title="Sales pipeline" description="Review deal stage, ownership, close dates, and probability." />

      <div className="page-actions">
        <button className="button" data-guide-id="deals-pipeline-view" type="button" onClick={() => setSelectedDealName(null)}>Pipeline view</button>
        <button className="button primary" data-guide-id="deals-new" type="button" onClick={() => setIsNewDealOpen(true)}>New deal</button>
      </div>

      <div className="pipeline-board">
        {dealsByStage.map((column) => (
          <section className="pipeline-column" data-guide-id={`deals-stage-${column.stage.toLowerCase()}`} key={column.stage}>
            <div className="pipeline-column-header">
              <h3>{column.stage}</h3>
              <Badge tone={badgeToneForValue(column.stage)}>{column.deals.length}</Badge>
            </div>
            {column.deals.map((deal) => (
              <button className="deal-card" data-guide-id={deal.guideId} key={deal.name} type="button" onClick={() => setSelectedDealName(deal.name)}>
                <div className="deal-title-row">
                  <div>
                    <h4>{deal.name}</h4>
                    <span>{deal.company}</span>
                  </div>
                  <strong>{deal.value}</strong>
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
            <button className="button" type="button" onClick={() => setSelectedDealName(null)}>Close</button>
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
        <div className="demo-modal-backdrop">
          <section className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="deal-modal-title" data-guide-id="deal-form-modal">
            <h3 id="deal-modal-title">New deal</h3>
            <label>
              <span>Name</span>
              <input className="input" data-guide-id="deal-form-name" readOnly value={demoDeal.name} />
            </label>
            <label>
              <span>Company</span>
              <input className="input" data-guide-id="deal-form-company" readOnly value={demoDeal.company} />
            </label>
            <label>
              <span>Value</span>
              <input className="input" data-guide-id="deal-form-value" readOnly value={demoDeal.value} />
            </label>
            <div className="modal-actions">
              <button className="button" type="button" onClick={() => setIsNewDealOpen(false)}>Cancel</button>
              <button
                className="button primary"
                data-guide-id="deal-form-save"
                type="button"
                onClick={() => {
                  setPipelineDeals((currentDeals) =>
                    currentDeals.some((deal) => deal.guideId === demoDeal.guideId) ? currentDeals : [demoDeal, ...currentDeals]
                  );
                  setIsNewDealOpen(false);
                }}
              >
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
  const [taskRows, setTaskRows] = useState(tasks);
  const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);

  const saveDemoTask = () => {
    setTaskRows((currentTasks) =>
      currentTasks.some((task) => task.guideId === demoTask.guideId) ? currentTasks : [demoTask, ...currentTasks]
    );
    setIsNewTaskOpen(false);
  };

  const markTaskDone = (guideId: string) => {
    setTaskRows((currentTasks) =>
      currentTasks.map((task) => task.guideId === guideId ? { ...task, status: "Done" } : task)
    );
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Tasks" title="Team follow-ups" description="Coordinate next actions across accounts and opportunities." />

      <div className="page-actions">
        <button className="button" data-guide-id="tasks-calendar" type="button">Calendar</button>
        <button className="button primary" data-guide-id="tasks-new" type="button" onClick={() => setIsNewTaskOpen(true)}>New task</button>
      </div>

      <Card>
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
              {taskRows.map((task) => (
                <tr data-guide-id={task.guideId} key={task.title}>
                  <td>{task.title}</td>
                  <td>{task.account}</td>
                  <td>{task.owner}</td>
                  <td>{task.due}</td>
                  <td><Badge tone={badgeToneForValue(task.priority)}>{task.priority}</Badge></td>
                  <td><Badge tone={badgeToneForValue(task.status)}>{task.status}</Badge></td>
                  <td>
                    <button className="button table-action" type="button" disabled={task.status === "Done"} onClick={() => markTaskDone(task.guideId)}>
                      Mark done
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="card-heading">
          <h3>Focus for today</h3>
          <span>Recommended follow-ups</span>
        </div>
        <ul className="focus-list">
          {taskRows.filter((task) => task.status !== "Done").slice(0, 3).map((task) => (
            <li key={task.guideId}>{task.title} for {task.account}.</li>
          ))}
        </ul>
      </Card>

      {isNewTaskOpen ? (
        <div className="demo-modal-backdrop">
          <section className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title" data-guide-id="task-form-modal">
            <h3 id="task-modal-title">New task</h3>
            <label>
              <span>Task</span>
              <input className="input" data-guide-id="task-form-title" readOnly value={demoTask.title} />
            </label>
            <label>
              <span>Account</span>
              <input className="input" data-guide-id="task-form-account" readOnly value={demoTask.account} />
            </label>
            <label>
              <span>Due</span>
              <input className="input" data-guide-id="task-form-due" readOnly value={demoTask.due} />
            </label>
            <div className="modal-actions">
              <button className="button" type="button" onClick={() => setIsNewTaskOpen(false)}>Cancel</button>
              <button className="button primary" data-guide-id="task-form-save" type="button" onClick={saveDemoTask}>Save task</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function ReportsPage(): JSX.Element {
  const [reportType, setReportType] = useState("Pipeline report");
  const [dateRange, setDateRange] = useState("This quarter");
  const [team, setTeam] = useState("All sales reps");
  const [generatedReport, setGeneratedReport] = useState("No report generated yet.");

  const generateReport = () => {
    setGeneratedReport(`${reportType} generated for ${team.toLowerCase()} across ${dateRange.toLowerCase()}.`);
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
          <button className="button primary" data-guide-id="reports-generate" type="button" onClick={generateReport}>Generate report</button>
        </div>
      </Card>

      <div className="stats-grid report-stats">
        <StatCard guideId="reports-forecasted-revenue" label="Forecasted revenue" value={reportType === "Forecast report" ? "$244K" : "$206K"} detail="Weighted by probability" />
        <StatCard guideId="reports-average-deal-size" label="Average deal size" value="$72.5K" detail="Across open pipeline" />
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
  return (
    <div className="settings-content">
      <h3>Profile</h3>
      <label>
        <span>Name</span>
        <input className="input" data-guide-id="settings-profile-name" readOnly value="Maya Patel" />
      </label>
      <label>
        <span>Email</span>
        <input className="input" data-guide-id="settings-profile-email" readOnly value="maya@nimbus.example" />
      </label>
      <label>
        <span>Timezone</span>
        <select className="select" data-guide-id="settings-profile-timezone" defaultValue="Pacific Time">
          <option>Pacific Time</option>
        </select>
      </label>
      <button className="button primary" data-guide-id="settings-save-profile" type="button">Save profile</button>
    </div>
  );
}

function TeamSettings(): JSX.Element {
  const [members, setMembers] = useState([
    { name: "Maya Patel", guideId: "settings-team-maya-patel" },
    { name: "Owen Brooks", guideId: "settings-team-owen-brooks" },
    { name: "Ava Stone", guideId: "settings-team-ava-stone" }
  ]);

  const inviteTeammate = () => {
    setMembers((currentMembers) =>
      currentMembers.some((member) => member.guideId === "settings-team-noah-kim")
        ? currentMembers
        : [...currentMembers, { name: "Noah Kim", guideId: "settings-team-noah-kim" }]
    );
  };

  return (
    <div className="settings-content">
      <h3>Team</h3>
      <div className="member-list">
        {members.map((member) => (
          <div className="member-row" data-guide-id={member.guideId} key={member.name}>
            <span>{member.name}</span>
            <Badge tone="gray">Sales</Badge>
          </div>
        ))}
      </div>
      <button className="button" data-guide-id="settings-invite-teammate" type="button" onClick={inviteTeammate}>Invite teammate</button>
    </div>
  );
}

function NotificationSettings(): JSX.Element {
  const [settings, setSettings] = useState(initialNotificationSettings);
  const [saveMessage, setSaveMessage] = useState("");

  const toggleSetting = (guideId: string) => {
    setSettings((currentSettings) =>
      currentSettings.map((setting) =>
        setting.guideId === guideId ? { ...setting, enabled: !setting.enabled } : setting
      )
    );
    setSaveMessage("");
  };

  return (
    <div className="settings-content">
      <h3>Notifications</h3>
      <div className="toggle-list">
        {settings.map((setting) => (
          <button
            aria-pressed={setting.enabled}
            className="toggle-row"
            data-guide-id={setting.guideId}
            key={setting.label}
            type="button"
            onClick={() => toggleSetting(setting.guideId)}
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
        onClick={() => setSaveMessage("Notification preferences saved.")}
      >
        Save notification preferences
      </button>
      {saveMessage.length > 0 ? <p className="settings-save-message" role="status">{saveMessage}</p> : null}
    </div>
  );
}

function IntegrationSettings(): JSX.Element {
  const [integrations, setIntegrations] = useState<Array<{
    name: string;
    status: IntegrationStatus;
    guideId: string;
    actionGuideId: string;
    actionLabel: string;
  }>>([
    { name: "Slack", status: "Not connected", guideId: "settings-integration-slack", actionGuideId: "settings-connect-slack", actionLabel: "Connect" },
    { name: "Gmail", status: "Connected", guideId: "settings-integration-gmail", actionGuideId: "settings-manage-gmail", actionLabel: "Manage" },
    { name: "HubSpot Import", status: "Not connected", guideId: "settings-integration-hubspot-import", actionGuideId: "settings-run-hubspot-import", actionLabel: "Run import" }
  ]);

  const activateIntegration = (name: string) => {
    setIntegrations((currentIntegrations) =>
      currentIntegrations.map((integration) =>
        integration.name === name
          ? { ...integration, status: "Connected", actionLabel: integration.name === "Gmail" ? "Manage" : "Connected" }
          : integration
      )
    );
  };

  return (
    <div className="settings-content">
      <h3>Integrations</h3>
      <div className="integration-grid">
        {integrations.map((integration) => (
          <div className="integration-card" data-guide-id={integration.guideId} key={integration.name}>
            <div>
              <strong>{integration.name}</strong>
              <p>{integration.status === "Connected" ? "Syncing CRM activity into the workspace." : "Available for guided setup in this demo."}</p>
            </div>
            <Badge tone={integration.status === "Connected" ? "green" : "gray"}>{integration.status}</Badge>
            <button className="button" data-guide-id={integration.actionGuideId} type="button" onClick={() => activateIntegration(integration.name)}>{integration.actionLabel}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
