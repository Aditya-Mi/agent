# Future Goal: Adaptive Canvas Guide

## Direction

For the demo, we can use the CRM's `data-guide-id` attributes because they give stable, precise targets.

For the real product, the guide should not depend on app-provided IDs. The universal flow should be screenshot-first:

```txt
current screen screenshot -> AI understands visible UI -> AI returns draw coordinates -> transparent canvas overlay draws guidance
```

## Current build decision

Use **Option 1: First-party/demo mode** for the current CRM demo.

This means the current build should finish the `data-guide-id` + DOM snapshot layer first. Do not build the universal screenshot-only coordinate system yet. The universal canvas/vision path stays a future direction after the demo proves the guided-flow experience.

## Targeting levels

1. **First-party/demo mode**
   - Use `data-guide-id` and DOM snapshot.
   - Most reliable for our own demo app.
   - Good for proving guided flows quickly.

2. **Browser/app integration mode**
   - Use screenshot plus accessibility tree or DOM tree when available.
   - Better than screenshot alone because labels, roles, and states are explicit.

3. **Universal mode**
   - Use screenshot/OCR/vision only.
   - AI detects visible targets and returns screen coordinates.
   - Works for arbitrary pages or apps where no IDs exist.

## Canvas overlay contract

The canvas layer does not need element IDs. It only needs coordinates and guide copy:

```json
{
  "steps": [
    {
      "box": { "x": 120, "y": 240, "w": 300, "h": 40 },
      "message": "Edit your name here"
    },
    {
      "box": { "x": 520, "y": 680, "w": 160, "h": 44 },
      "message": "Save your changes here"
    }
  ]
}
```

The frontend draws highlights, arrows, dimming, and labels on a transparent canvas overlay.

## Adaptive guide behavior

The user states a goal, for example:

```txt
I want to change my name and email.
```

The AI receives the current screenshot and any available tree/context, then returns the best guided path:

```txt
highlight name field -> highlight email field -> highlight save button
```

For another user goal:

```txt
I want to update company information.
```

The AI chooses a different path based on what is visible on the current screen.

## Product principle

`data-guide-id` is an optimization, not the foundation.

The foundation is:

```txt
visual understanding + optional structure -> coordinate-based canvas guidance
```

This keeps the system useful beyond one web app and allows future support for arbitrary websites, Electron apps, and desktop-style surfaces where only screenshots or accessibility data may be available.
