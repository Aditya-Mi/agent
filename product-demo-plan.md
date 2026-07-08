# Product Demo Build Plan — Smart Guided Agent

## Goal

Build a realistic product demo for the **Smart Guided Agent** described in `product.md`.

The demo should prove one core idea:

> This is not a chatbot that explains the product. This is an AI guide that watches the live app screen, chooses the next real UI element, and teaches the user by guiding them through the actual workflow one step at a time.

We should **not build the full product yet**. We should build a focused, realistic demo using a fake CRM website.

---

## Demo concept

Create a fake SaaS app called **Nimbus CRM**.

Nimbus CRM should feel like a real business app, with pages such as:

- Dashboard
- Contacts
- Companies
- Deals / Pipeline
- Tasks
- Reports
- Settings
- Notifications
- User profile

Then mount the guided agent on top of the CRM.

The user should be able to open the assistant and type a natural request, such as:

> Turn off weekly summary emails.

The agent should then:

1. Dim the whole screen.
2. Highlight exactly one real UI element.
3. Show a short instruction, such as “Open Settings.”
4. Allow the user to click only the highlighted real element.
5. Wait for the CRM screen to change.
6. Read the new screen state.
7. Choose the next step.
8. Repeat until the task is done.

The user learns by doing the real task, not by reading documentation.

---

## What the demo must prove

The demo should prove five things.

### 1. Natural-language goal

The user should type normal language, not select from a hardcoded menu.

Example:

> I want to turn off weekly email reports.

### 2. Real UI guidance

The agent should guide the user through the actual CRM UI.

It should not just display help text.

### 3. One-step-at-a-time planning

The agent should not generate a full static checklist upfront.

It should choose only the next action based on what is visible now.

### 4. Replanning after every action

After each user click, the agent should inspect the new state of the page and decide what to do next.

This matters because the UI can change through:

- route navigation
- tabs
- modals
- drawers
- dropdowns
- form state
- saved settings

### 5. Scripted fallback

The live demo should work even if the LLM API is unavailable.

Known demo flows should have scripted fallback steps so the demo does not break during a presentation.

---

## Recommended tech stack

Use boring, reliable frontend tech.

### Frontend

Recommended:

- React
- Vite
- TypeScript
- Tailwind CSS

Optional:

- shadcn/ui, if we want faster polished UI components

### State

Use:

- React state
- localStorage

For the first demo, we do not need a real backend database.

Store fake CRM state locally:

- contacts
- deals
- tasks
- notification settings
- report filters
- user profile settings
- completed guided steps

### Brain API

Use one API endpoint or local server function:

```txt
POST /api/guide/next-step
```

Input example:

```json
{
  "goal": "turn off weekly summary emails",
  "currentRoute": "/settings/notifications",
  "completedSteps": [
    {
      "target": "sidebar-settings",
      "action": "click"
    }
  ],
  "snapshot": [
    {
      "id": "notifications-weekly-summary-toggle",
      "role": "switch",
      "label": "Weekly summary email",
      "state": "on"
    }
  ]
}
```

Output example:

```json
{
  "status": "continue",
  "targetId": "notifications-weekly-summary-toggle",
  "instruction": "Turn off Weekly summary email.",
  "expectedAction": "click"
}
```

Completion output:

```json
{
  "status": "done",
  "message": "Weekly summary emails are now turned off."
}
```

---

## Architecture

The demo should have two layers:

1. **Nimbus CRM** — the fake CRM website.
2. **Guided agent widget** — the product layer mounted on top.

```mermaid
flowchart TD
  A[Nimbus CRM UI] --> B[DOM Snapshot Collector]
  B --> C[Step Engine]
  C --> D{Brain}
  D --> E[LLM Planner]
  D --> F[Scripted Fallback]
  C --> G[Overlay Engine]
  G --> H[User Clicks Real UI]
  H --> A
```

---

## Suggested project structure

```txt
src/
  app/
    crm/
      Dashboard.tsx
      Contacts.tsx
      Deals.tsx
      Tasks.tsx
      Reports.tsx
      Settings.tsx

  guide/
    GuideWidget.tsx
    GuideOverlay.tsx
    GuideTooltip.tsx
    snapshotDom.ts
    guideEngine.ts
    scriptedFlows.ts
    brainClient.ts
    types.ts
```

The `guide/` code should be written like an embeddable third-party widget.

It should not depend heavily on Nimbus CRM internals.

The CRM provides the page. The guide discovers visible elements from the DOM.

---

## Nimbus CRM pages

### Dashboard

Purpose: main landing page.

Elements:

- revenue cards
- open deals summary
- upcoming tasks
- recent activity feed
- sidebar navigation
- top search box
- quick action button

Useful guide targets:

```html
<button data-guide-id="sidebar-contacts">Contacts</button>
<button data-guide-id="sidebar-deals">Deals</button>
<button data-guide-id="sidebar-reports">Reports</button>
<button data-guide-id="sidebar-settings">Settings</button>
```

---

### Contacts

Purpose: test search, filters, table rows, and forms.

Elements:

- contacts table
- search input
- add contact button
- filter dropdown
- contact detail drawer or modal

Demo tasks:

- Add a new contact.
- Find Sarah Chen.
- Filter contacts by enterprise customers.
- Update a contact phone number.

This page proves the guide can handle inputs, modals, and save actions.

---

### Deals / Pipeline

Purpose: test a more complex CRM workflow.

Elements:

- Kanban pipeline columns
- deal cards
- deal detail drawer
- stage dropdown
- owner selector
- close date field

Demo tasks:

- Move Acme Corp to Negotiation.
- Create a new deal.
- Change the owner of a deal.
- Update the deal value.

This page proves the guide can handle dynamic UI and state changes.

---

### Tasks

Purpose: test operational workflows.

Elements:

- task list
- priority dropdown
- due date picker
- assignee dropdown
- complete checkbox

Demo tasks:

- Create a follow-up task for Sarah.
- Mark an overdue task complete.
- Assign the proposal task to Maya.

---

### Reports

Purpose: make the CRM feel larger and more realistic.

Elements:

- report type dropdown
- date range selector
- team filter
- generate report button
- export button

Demo tasks:

- Generate a pipeline report for this quarter.
- Export the sales report.
- Show last month’s won deals.

---

### Settings

Purpose: best first page for the hero demo.

Sections:

- Profile
- Team
- Notifications
- Integrations
- Billing placeholder

Demo tasks:

- Change notification settings.
- Turn off weekly summary emails.
- Connect Slack.
- Change timezone.
- Invite a teammate.

---

## First hero demo flow

Start with one polished flow:

> Turn off weekly summary emails.

Initial state:

- User is on the dashboard.
- Weekly summary emails are enabled.

Steps:

1. Agent highlights **Settings** in the sidebar.
   - Instruction: “Open Settings.”

2. User clicks Settings.

3. Settings page opens.
   - Agent highlights the **Notifications** tab.
   - Instruction: “Go to Notifications.”

4. User clicks Notifications.

5. Notifications tab opens.
   - Agent highlights the **Weekly summary email** toggle.
   - Instruction: “Turn off Weekly summary email.”

6. User clicks the toggle.

7. Toggle changes off.
   - Agent highlights **Save changes**.
   - Instruction: “Save your notification preferences.”

8. User clicks Save changes.

9. Agent shows completion message:

> Done — weekly summary emails are turned off.

This is the cleanest first demo because it proves:

- navigation
- tabs
- toggle state
- save action
- completion detection

---

## Other strong demo flows

### Flow 2: Add a new contact

User asks:

> Add Sarah Chen as a new contact.

Steps:

1. Open Contacts.
2. Click Add contact.
3. Fill name.
4. Fill email.
5. Select company.
6. Save.
7. Confirm the contact exists.

This tests forms.

---

### Flow 3: Move a deal through the pipeline

User asks:

> Move the Acme deal to negotiation.

Steps:

1. Open Deals.
2. Find the Acme Corp card.
3. Open the card or detail drawer.
4. Change stage to Negotiation.
5. Save.
6. Confirm the card moved.

This tests dynamic UI.

---

### Flow 4: Generate a report

User asks:

> Generate a pipeline report for this quarter.

Steps:

1. Open Reports.
2. Select Pipeline report.
3. Select This quarter.
4. Click Generate.
5. Confirm the report appears.

This tests filters and loading states.

---

### Flow 5: Invite a teammate

User asks:

> Invite Maya to the workspace.

Steps:

1. Open Settings.
2. Open Team tab.
3. Click Invite teammate.
4. Fill email.
5. Select role.
6. Send invite.

This tests modal plus form behavior.

---

## Guide widget behavior

The guide widget should include:

- floating assistant button
- chat panel
- goal input
- current instruction
- step state
- completion state
- error or blocked state

Basic flow:

1. User enters goal.
2. Widget snapshots visible interactive elements.
3. Brain chooses one next target.
4. Overlay highlights target.
5. User clicks target.
6. Widget waits for UI to settle.
7. Widget snapshots again.
8. Brain chooses the next target.
9. Repeat until done.

---

## DOM snapshot design

The snapshot collector should serialize only useful interactive elements.

Include:

- `data-guide-id`
- tag
- role
- visible text
- aria label
- placeholder
- value
- checked state
- disabled state
- current route

Example:

```json
[
  {
    "id": "sidebar-settings",
    "tag": "button",
    "role": "navigation",
    "text": "Settings",
    "visible": true
  },
  {
    "id": "top-search",
    "tag": "input",
    "role": "searchbox",
    "placeholder": "Search contacts, deals, tasks",
    "visible": true
  }
]
```

Do not send raw HTML to the LLM.

The snapshot should be compact enough for the model to reason over.

---

## DOM annotation strategy

For the demo CRM, manually annotate important elements with `data-guide-id`.

Example:

```html
<button data-guide-id="sidebar-settings">
  Settings
</button>

<button data-guide-id="settings-tab-notifications">
  Notifications
</button>

<button
  data-guide-id="notifications-weekly-summary-toggle"
  aria-pressed="true"
>
  Weekly summary email
</button>
```

This is acceptable for the demo.

Later product versions can explore:

- accessibility-tree discovery
- visual models
- browser extension APIs
- automatic element detection

For the first demo, manual IDs are better because they are reliable.

---

## Overlay engine

The overlay is the most important visible part of the product.

Required behavior:

- dark transparent background
- spotlight around target
- pulsing border
- arrow tooltip
- short instruction text
- clicks outside target blocked
- highlighted target remains clickable
- overlay follows target on scroll or resize
- overlay disappears during transition
- overlay reappears after the next step is computed

Implementation approach:

Use four fixed-position overlay rectangles instead of one complex CSS mask:

- top strip
- left strip
- right strip
- bottom strip

The target itself remains uncovered, so the real click passes through.

Pseudo-code:

```ts
const rect = target.getBoundingClientRect();

const top = {
  top: 0,
  left: 0,
  width: "100%",
  height: rect.top
};

const left = {
  top: rect.top,
  left: 0,
  width: rect.left,
  height: rect.height
};

const right = {
  top: rect.top,
  left: rect.right,
  width: window.innerWidth - rect.right,
  height: rect.height
};

const bottom = {
  top: rect.bottom,
  left: 0,
  width: "100%",
  height: window.innerHeight - rect.bottom
};
```

---

## Step engine

The step engine controls the guided loop.

Responsibilities:

- start a guide session
- store the user goal
- store completed steps
- request the next step
- show overlay
- detect target click
- wait for DOM or route to settle
- resnapshot screen
- handle completion
- handle blocked states

Important behavior:

The guide should hide briefly after a click, wait for the UI to settle, then reappear with the next target.

Example timing:

```txt
click target
→ hide overlay
→ wait 300–700ms
→ read route and DOM
→ ask brain for next step
→ show overlay again
```

---

## Brain contract

The brain should return strict JSON.

Type:

```ts
export type BrainResult =
  | {
      status: "continue";
      targetId: string;
      instruction: string;
      expectedAction: "click" | "type" | "select";
      value?: string;
    }
  | {
      status: "done";
      message: string;
    }
  | {
      status: "blocked";
      reason: string;
    };
```

Rules:

1. Return one step only.
2. Choose only a `targetId` from the current snapshot.
3. Never invent selectors.
4. If no valid target exists, return `blocked`.
5. If the task is already complete, return `done`.

Bad output:

```json
{
  "steps": [
    "click settings",
    "click notifications",
    "turn off weekly emails"
  ]
}
```

Good output:

```json
{
  "status": "continue",
  "targetId": "sidebar-settings",
  "instruction": "Open Settings.",
  "expectedAction": "click"
}
```

---

## Scripted fallback

Scripted fallback should protect the live demo.

It is not the main product, but it keeps known flows working when the LLM is unavailable.

Example:

```ts
const scriptedFlows = [
  {
    id: "turn-off-weekly-summary",
    match: [
      "turn off weekly summary",
      "disable weekly emails",
      "weekly report emails"
    ],
    steps: [
      {
        route: "/dashboard",
        targetId: "sidebar-settings",
        instruction: "Open Settings."
      },
      {
        route: "/settings",
        targetId: "settings-tab-notifications",
        instruction: "Go to Notifications."
      },
      {
        route: "/settings/notifications",
        targetId: "notifications-weekly-summary-toggle",
        instruction: "Turn off Weekly summary email."
      },
      {
        route: "/settings/notifications",
        targetId: "settings-save-button",
        instruction: "Save your changes."
      }
    ]
  }
];
```

Even scripted fallback should still:

- advance one step at a time
- resnapshot after each click
- verify target exists
- skip completed steps when possible
- recover when user starts on a later screen

---

## Important product decision

The first demo should not be fully automatic.

Bad demo:

> User asks something and AI clicks everything automatically.

Better demo:

> User asks something and AI teaches them by guiding their real clicks.

The product vision is “doing, not telling.”

So the user should perform the actual clicks.

The agent may help with typing or selecting later, but the first demo should focus on click-through guidance.

---

## What not to build yet

Do not include these in the first demo:

- real cross-website support
- browser extension
- pixel-level computer vision
- full accessibility-tree inference
- autonomous clicking
- real CRM backend
- real authentication
- real billing
- complex permissions
- analytics dashboard
- voice input
- multi-language support

These are future product directions.

The first goal is a convincing guided-agent experience inside one realistic CRM.

---

## Build phases

### Phase 1 — CRM shell

Build the fake Nimbus CRM UI.

Deliverables:

- dashboard
- contacts page
- deals page
- tasks page
- reports page
- settings page
- sidebar navigation
- realistic fake data
- desktop-friendly layout

Goal:

> Make Nimbus CRM feel believable.

---

### Phase 2 — Guide IDs and snapshot collector

Add `data-guide-id` to important UI elements.

Deliverables:

- all important buttons, tabs, inputs, and toggles have guide IDs
- snapshot function lists visible interactive elements
- snapshot includes text, role, value, and state

Goal:

> The guide can see the CRM in a compact, stable way.

---

### Phase 3 — Overlay engine

Build the visual guidance layer.

Deliverables:

- highlight by `targetId`
- dim everything except target
- block outside clicks
- allow target clicks
- show tooltip and arrow
- reposition on scroll and resize

Goal:

> The visible product magic works before AI is added.

---

### Phase 4 — Step engine

Build the one-step guide loop.

Deliverables:

- start guide from user goal
- show current step
- detect target click
- hide overlay during transition
- wait for UI settle
- resnapshot DOM
- request next step

Goal:

> The guide behaves like a real adaptive agent loop.

---

### Phase 5 — Scripted fallback flows

Add stable demo flows.

Start with:

1. Turn off weekly summary emails.
2. Add a contact.
3. Move a deal to Negotiation.

Goal:

> The live demo works without an LLM API key.

---

### Phase 6 — LLM planner

Add optional LLM planning.

Deliverables:

- send compact snapshot to brain
- receive strict JSON
- validate returned target exists
- fallback on invalid response
- support paraphrased user goals

Goal:

> The demo proves real-time planning, not only pre-authored tours.

---

### Phase 7 — Demo polish

Polish after the core flow works.

Add:

- assistant avatar
- smooth transitions
- thinking state
- completion state
- reset demo button
- seeded fake data
- better tooltip copy
- polished CRM styling

Goal:

> The demo feels ready to show to users, investors, or teammates.

---

## Minimum viable demo

If we want the smallest impressive version, build only this:

### CRM pages

- Dashboard
- Settings
  - Profile tab
  - Notifications tab
- Contacts
- Deals

### Guide flows

- Turn off weekly summary emails
- Add a contact
- Move a deal stage

### Agent features

- floating widget
- chat input
- snapshot collector
- overlay engine
- step engine
- scripted fallback
- optional LLM planner

This is enough to show the product clearly.

---

## The wow moment

The strongest demo moment is replanning.

Example:

User asks:

> Turn off weekly summary emails.

If the user starts on the dashboard, the agent highlights Settings.

If the user is already on Settings, the agent skips Settings and highlights Notifications.

If the Notifications tab is already open, the agent skips that and highlights the toggle.

This proves the product is not just a static product tour.

---

## User-facing instruction style

Instructions should be short.

Good:

- Open Settings.
- Go to Notifications.
- Turn off Weekly summary email.
- Save your changes.

Bad:

- In order to configure the notification preferences associated with your user account, please navigate to the settings panel.

The agent should sound like a coworker pointing at the screen.

---

## Main risks

### Risk 1: It looks like a normal product tour

Avoid this by:

- accepting natural language
- replanning from snapshots
- skipping already-completed steps
- supporting different starting pages

### Risk 2: LLM chooses wrong elements

Avoid this by:

- using strict JSON
- allowing only target IDs from the snapshot
- validating the target exists before showing overlay
- falling back or blocking when invalid

### Risk 3: Overlay click-through is buggy

Avoid this by:

- using four overlay rectangles
- leaving target uncovered
- recomputing target position on scroll and resize
- adding padding around spotlight

### Risk 4: CRM feels fake

Avoid this by:

- realistic data
- tables and filters
- deal pipeline
- settings pages
- toast notifications
- real state changes

### Risk 5: Demo breaks live

Avoid this by:

- scripted fallback
- reset demo state button
- deterministic seed data
- known hero flows
- optional LLM toggle

---

## Recommendation

Build in this order:

1. Nimbus CRM shell
2. Settings and Notifications hero flow
3. Overlay engine
4. Step engine
5. Scripted fallback for the hero flow
6. Additional flows
7. LLM planner
8. Polish

Do not start with the LLM.

Start with the interaction model:

> user asks → overlay points → user clicks → UI changes → agent replans → next overlay

That is the product.

---

## Final demo target

The finished demo should let us say:

> This is not a chatbot and not a product tour. The agent reads the live CRM screen, chooses the next real UI action, and teaches the user by guiding them through the actual workflow one step at a time.
