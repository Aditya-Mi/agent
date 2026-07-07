# Guided Agent Demo — Nimbus CRM

A working demo of an **AI-powered on-screen guide**: ask the floating agent
"how do I …?" and it walks you through the real UI step by step — a dimmed
overlay spotlights the exact element to click, you click *through* the
overlay, the agent detects the screen change and points at the next step.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173, click the ✨ button (bottom-right), and ask
something like *"How do I turn off email notifications?"* or use a
suggestion chip.

## Two guide modes

- **AI mode (Option A):** put an OpenRouter key in `.env`
  (`VITE_OPENROUTER_API_KEY=…`). Each step, the agent sends a compact
  snapshot of the interactive elements on screen to the LLM, which returns
  the next element to click. Works for unscripted questions too.
- **Offline mode (Option B, automatic fallback):** with no key (or if the
  API fails mid-flow), four pre-scripted flows keep the demo working:
  add a contact, email notifications, dark mode, invite a teammate.

The demo runs the key in the browser — fine locally, don't deploy it
publicly with a real key.

## How it works

- `src/crm/` — the fake CRM (Dashboard / Contacts / Deals / Settings).
  Every interactive element carries a stable `data-guide-id`.
- `src/guide/Overlay.jsx` — four dim strips surround a "hole" over the
  target, so only the highlighted element receives real clicks; a pulsing
  ring + arrowed tooltip point at it.
- `src/guide/stepEngine.js` — waits for the user's click on the target,
  then waits for the DOM to settle (MutationObserver) before planning the
  next step.
- `src/guide/brain.js` — LLM step planner (OpenRouter, strict-JSON reply,
  validated against the current screen).
- `src/guide/scriptedFlows.js` — fallback flows + keyword intent matcher.
- `src/guide/GuideAgent.jsx` — the chat widget and the guidance loop.
