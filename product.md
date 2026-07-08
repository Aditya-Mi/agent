# Product Vision — The Smart Guided Agent

## What we are building

An **AI agent that lives on any website and teaches users how to use it — by
doing, not by telling.**

A user asks a question the way they'd ask a colleague: *"How do I change my
notification settings?"* Instead of replying with a wall of text or a help
article, the agent takes over the screen:

1. A **transparent overlay** dims the entire page.
2. A **spotlight + arrow** points at exactly one element: *"First, click here."*
3. Everything else on the page is blocked — but that one element is
   **click-through**: the user performs the real action on the real UI.
4. The moment they click, the overlay disappears, the agent **detects the new
   screen state** (navigation, modal, tab, form), computes the next step, and
   the overlay reappears pointing at the next element.
5. This repeats — one step at a time — until the task is actually done.

The user doesn't read documentation. They *do the task once, guided*, and
they've learned it.

## Why this is different from existing product tours

Tools like Intercom Tours, Userpilot, or driver.js play back **pre-authored,
hard-coded walkthroughs**: someone has to script every flow in advance, and the
tour breaks when the UI changes or the user goes off-script.

Our agent **authors the tour in real time**:

- The user can ask *anything* — there is no fixed list of supported questions.
- On every step, the agent reads a compact snapshot of the interactive elements
  actually on screen and decides the single next action with an LLM.
- Because it re-plans after every click, it adapts to whatever screen actually
  appears — modals, redirects, states the author never anticipated.

**Pre-scripted tours are our fallback, not our product.** If the LLM is
unreachable, known flows still play back scripted — the demo (and later the
product) degrades gracefully instead of dying.

## How it works (architecture)

| Layer | Role |
|---|---|
| **Agent widget** | Floating mascot button + chat panel where the user asks their goal. |
| **Overlay engine** | Dim strips surround a "hole" over the target element — real clicks pass through the hole; everything else is blocked. Pulsing ring + arrowed tooltip carry the instruction. |
| **DOM snapshot** | Serializes only the interactive elements on screen (`data-guide-id`, tag, text, value/state) — a ~40-line description an LLM can reason over, not raw HTML. |
| **Brain (LLM)** | Given goal + completed steps + current snapshot, returns strict JSON: the one next element to act on, the instruction, or "done". One step per call — never a full plan up front. |
| **Step engine** | Detects the user's click on the target, waits for the DOM/route to settle, then asks the brain for the next step. Re-plans if the expected element vanished. |
| **Scripted fallback** | Keyword-matched, pre-authored flows used when there is no API key or the LLM fails mid-flow. |

## What this repo is

A **working demo** of the concept: a realistic fake CRM ("Nimbus CRM" —
dashboard, reports, contacts, deals, tasks, settings) with the guided agent
mounted on top. The agent layer is written as if it were an embeddable
third-party widget, so the demo doubles as an architecture proof for the real
product.


## Where this can go

- **Embeddable widget** (JS snippet) any SaaS can drop into their app, or a
  **browser extension** that guides users across any website. *(direction not
  yet decided)*
- Auto-discovery of interactive elements (accessibility tree / visual model)
  so host sites don't need to annotate `data-guide-id`s.
- Voice input, multi-language instructions.
- Analytics: which tasks users ask for most is a direct map of UX pain points.
