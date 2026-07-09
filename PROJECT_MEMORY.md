# Project Memory — Guided Agent Demo

> Context file for AI assistants (Claude Desktop, etc.). Read this to get full context
> on the product, the demo codebase, decisions already made, and open items.
> Last updated: 2026-07-09 (TypeScript-rewrite branch `feat/new_demo`).
> Owner: Aditya Mittal (adityamittal0918@gmail.com).

## What the product is

An **AI-powered guided agent** — an embeddable widget that lives on any website.
When a user asks "how do I change X?":

1. A transparent overlay dims the page and spotlights exactly **one** element with a
   pulsing ring, arrow, and tooltip ("First, click this button").
2. The user clicks **through** the overlay onto the real element (the click is real —
   the app actually responds).
3. The overlay disappears, the agent detects the new screen state, and re-renders the
   overlay for the next step — repeating until the task is done.

**Positioning (decided): B2B SaaS.** An AI-native Digital Adoption Platform — competes
with WalkMe / Whatfix / Pendo, but with **zero authoring**: instead of manually
scripting walkthroughs, an LLM plans each step live from a DOM snapshot. Buyers:
SaaS companies wanting lower support load and better onboarding/activation.

**Product name: NOT yet chosen.** Shortlist from brainstorm: **Sarathi** (Sanskrit,
"charioteer who steers while you act" — best conceptual match), **Pharos** (Greek
lighthouse), **Tebiki** (Japanese, "guidance by hand"). "Koup" (knowledge + output)
was evaluated: brandable but fails the radio test (coup/koop/cope ambiguity);
"Koop" spelling suggested if the sound is preferred.

## The demo

A working demo in `/home/aditya/Desktop/Work/Demo`: a fake CRM dashboard
(**"Nimbus CRM"**) with the guide agent widget on top. Run with `npm run dev`
(Vite, http://localhost:5173).

**Stack:** Vite + React 18 + **TypeScript** (strict `.tsx`/`.ts`), react-router-dom 6,
`lucide-react` icons, hand-rolled CSS in `src/styles.css` (no UI library).
Build is `tsc --noEmit && vite build`.

**Two brain modes:**
- **AI mode (Option A):** the LLM planner now runs behind a **server endpoint**
  (`VITE_GUIDE_LLM_ENDPOINT`), not from the browser. `llmGuideBrain.ts` POSTs
  `{goal, currentRoute, completedSteps, snapshot:{currentRoute, elements[]}}` and
  expects strict JSON back with a `status` discriminant:
  `continue` `{targetId, instruction, expectedAction: click|type|select, placement?, value?}`,
  `done` `{message}`, or `blocked` `{reason}`. The result is validated against the live
  snapshot (`hasSnapshotTarget`) before use.
- **Offline mode (Option B, automatic fallback):** `scriptedGuideBrain.ts` — pre-scripted
  flows keyed to the 8 goals in `guideCatalog.ts` (turn off weekly emails, add contact,
  move deal, search contacts, generate report, invite teammate, connect Slack, create task).
  Used whenever the endpoint is empty/unset or the request fails/returns invalid JSON.

> ⚠️ **AI mode is currently NOT wired up on this branch.** `VITE_GUIDE_LLM_ENDPOINT`
> is not set in `.env` (which still only carries the legacy `VITE_OPENROUTER_API_KEY` +
> `VITE_GUIDE_MODEL`, neither of which the new `llmGuideBrain.ts` reads), and there is
> **no server in the repo**. So the demo runs entirely on the scripted brain today.
> Standing up a small backend that fronts the LLM (OpenRouter/Anthropic) and returns
> the JSON contract above is the open task to re-enable AI mode.

## Architecture map

Flat `src/` layout (TypeScript rewrite — the old `crm/` + `guide/` split is gone):

```
src/
├── main.tsx                 # React entry
├── App.tsx                  # EVERYTHING for the host app (1125 lines): router +
│                            #   all CRM pages inline (Dashboard, Contacts, Deals,
│                            #   Tasks, Reports, Settings w/ Profile|Team|Notifications
│                            #   |Integrations tabs) + wires guide engine/overlay/widget.
│                            #   Exposes window.__* test hooks (snapshot, start/stop, state).
├── styles.css               # all hand-rolled CSS
│   # ---- the embeddable guide layer ----
├── GuideWidget.tsx          # FAB + chat panel UI (driven by session state)
├── guideOverlay.tsx         # click-through spotlight overlay + tooltip placement
├── useGuideEngine.ts        # React hook: the guidance loop orchestrator
├── guideEngine.ts           # types + pure helpers (GuideBrain contract, session state,
│                            #   result→overlay step, guideSettleDelayMs=450)
├── guideSnapshot.ts         # serializes [data-guide-id] elements + current route
├── llmGuideBrain.ts         # server-endpoint planner + strict JSON validation
├── scriptedGuideBrain.ts    # offline fallback flows
└── guideCatalog.ts          # the 8 demo goals (key/goal/label/detail/route)
```

The `GuideBrain` type is a single async function `(request) => GuideBrainResult`;
both brains implement it, and `App.tsx` composes them: `createLlmGuideBrain({ endpoint,
fallbackBrain: createScriptedGuideBrain() })`.

## Key implementation techniques (hard-won)

- **Click-through spotlight:** 4 fixed dim `<div>` strips surround a "hole" over the
  target's bounding rect. Real clicks pass through the empty hole; the strips
  (`pointer-events: auto`) block everything else. Chosen over SVG masks. Pulsing ring
  is `pointer-events: none`. Tooltip placement flips right→left→bottom→top near
  viewport edges; rect tracked via requestAnimationFrame loop.
- **Stable targeting:** every interactive CRM element has a `data-guide-id`; the
  snapshot only serializes those (id, tag, text, value, switch state) — compact
  enough for cheap LLM calls. Guide's own UI is marked `data-guide-ui` and excluded.
- **Step advance:** capture-phase click listener on the target; then settle detection
  via MutationObserver (400 ms quiet, 2 s max) before planning the next step.
  `resolveTarget` polls every 120 ms for up to 3 s (elements may render late).
- **Typing works after step advance:** keyboard focus survives even though pointer
  events are blocked, so "click the input" steps let the user type normally.
- **Historical (pre-rewrite) LLM gotchas — now moot on this branch** because the
  browser no longer calls OpenRouter directly (planning moved server-side). Kept for
  whoever builds the backend: `xiaomi/mimo-v2.5` burned the whole `max_tokens` budget on
  hidden reasoning (fix: `reasoning: {enabled: false}` + `max_tokens: 1000`); and the
  2nd/3rd request randomly hung 30 s+ provider-side (fix: two-attempt retry with
  per-attempt timeouts `[15000, 30000]` ms). Re-implement these in the LLM server.

## Configuration

`.env` (gitignored — confirmed **untracked**; `git ls-files | grep env` shows only
node_modules paths). What the current code actually reads:

```
VITE_GUIDE_LLM_ENDPOINT=...              # URL of the LLM planner backend. Empty/unset
                                         #   ⇒ scripted fallback only (current state).
```

Legacy vars still sitting in `.env` but **no longer read by any code**:
`VITE_OPENROUTER_API_KEY`, `VITE_GUIDE_MODEL`. They were for the old browser-side
OpenRouter path; leave or clean up, but they don't enable AI mode anymore. To turn AI
mode on, stand up the backend and point `VITE_GUIDE_LLM_ENDPOINT` at it.

## Git state

- Repo: https://github.com/Aditya-Mi/agent.git — branches `main`, `test`, and
  **`feat/new_demo`** (all on `origin`).
- **`feat/new_demo` is the current source of truth** — the TypeScript rewrite
  documented above. `main`/`test` hold the older plain-JS (`.jsx`) app with the
  `crm/`+`guide/` split; do NOT treat those as current.
- Recent commits on `feat/new_demo`: `77c951a feat(guide): add smart demo assistant`,
  `182af98 fix(guide): route chat actions with AI`.
- Before any push, verify `.env` is untracked: `git ls-files | grep .env` should
  output nothing (confirmed clean 2026-07-09).

## Verification status (this branch)

- ⚠️ The playwright-core E2E notes below predate the TS rewrite and have **not** been
  re-run against `feat/new_demo` — treat them as unverified for this branch.
  App.tsx exposes `window.__collectGuideSnapshot / __startGuideSession /
  __stopGuideSession / __getGuideSessionState / __setGuideBrain` as automation hooks.
- Historical (old JS build): offline email-notifications (3 steps), add-contact incl.
  modal + typed value landing in table, Stop button, dim-layer click-blocking; zero
  console errors; FAB float animation required `force: true` for automated clicks.

## Open items

1. **Re-enable AI mode:** build the LLM planner backend that satisfies the
   `VITE_GUIDE_LLM_ENDPOINT` JSON contract (continue/done/blocked), port the historical
   reasoning-off + retry fixes into it, then point the env var at it.
2. Pick a product name (shortlist above), then rebrand widget + docs.
3. Re-run E2E verification against `feat/new_demo` (scripted flows at minimum).
4. See `PRODUCT.md` (repo root) for the full product vision, business model, and
   roadmap; `README.md` for run instructions.
