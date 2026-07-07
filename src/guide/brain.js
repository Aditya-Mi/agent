// Option A: live LLM step planning via OpenRouter.

const API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const TIMEOUT_MS = 12000;

export function hasApiKey() {
  return Boolean(import.meta.env.VITE_OPENROUTER_API_KEY);
}

const SYSTEM_PROMPT = `You are an on-screen guide embedded in "Nimbus CRM", a demo CRM web app.
Pages: Dashboard (/), Contacts (/contacts — has an "Add Contact" modal), Deals (/deals), Settings (/settings — tabs: Profile with name/email/theme, Notifications with switches, Team with invite form).

The user has a goal. You receive the interactive elements visible on the current screen and the steps already completed. Decide the SINGLE next element the user should interact with to move toward the goal.

Respond with ONLY a JSON object, no markdown fences, no prose:
{"targetId": string|null, "instruction": string, "event": "click"|"change", "done": boolean, "successMessage": string|null}

Rules:
- targetId MUST be exactly one id from the element list (or null when done=true).
- instruction: short, friendly, imperative, max 12 words (e.g. "First, open the Settings page.").
- event: "change" only for <select> dropdowns, otherwise "click".
- For text inputs, tell the user to click the field and type.
- Check element states: if a switch/value already matches the goal, or the last completed step achieved it, return done=true with a short celebratory successMessage.
- If the goal is impossible in this app, return done=true and explain briefly in successMessage.
- Never invent element ids. Never return more than one step.`;

export async function planNextStep({ goal, history, snapshot, signal }) {
  const key = import.meta.env.VITE_OPENROUTER_API_KEY;
  const model = import.meta.env.VITE_GUIDE_MODEL || 'anthropic/claude-sonnet-4.5';

  const timeoutCtl = new AbortController();
  const timer = setTimeout(() => timeoutCtl.abort(), TIMEOUT_MS);
  const onAbort = () => timeoutCtl.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'X-Title': 'Guided Agent Demo',
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 250,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: JSON.stringify({
              goal,
              completedSteps: history,
              currentScreen: snapshot,
            }),
          },
        ],
      }),
      signal: timeoutCtl.signal,
    });

    if (!res.ok) throw new Error(`OpenRouter error ${res.status}`);
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content ?? '';

    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1) throw new Error('No JSON in LLM response');
    const step = JSON.parse(text.slice(start, end + 1));

    if (step.done) {
      return { done: true, successMessage: step.successMessage || '✅ Done!' };
    }
    if (!snapshot.elements.some((e) => e.id === step.targetId)) {
      throw new Error(`LLM chose unknown element: ${step.targetId}`);
    }
    return {
      done: false,
      targetId: step.targetId,
      instruction: step.instruction || 'Click here',
      event: step.event === 'change' ? 'change' : 'click',
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
