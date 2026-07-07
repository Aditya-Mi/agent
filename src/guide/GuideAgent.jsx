import { useEffect, useRef, useState } from 'react';
import Overlay from './Overlay.jsx';
import { takeSnapshot } from './domSnapshot.js';
import { planNextStep, hasApiKey } from './brain.js';
import { matchFlow, flowSuggestions } from './scriptedFlows.js';
import { resolveTarget, waitForEvent, waitForSettle } from './stepEngine.js';

const MAX_STEPS = 12;

export default function GuideAgent() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      from: 'agent',
      text: "Hi! Ask me how to do anything in this CRM and I'll guide you through it, step by step.",
    },
  ]);
  const [input, setInput] = useState('');
  const [guiding, setGuiding] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [step, setStep] = useState(null);
  const abortRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, open]);

  const say = (from, text) => setMessages((m) => [...m, { from, text }]);

  async function startGuidance(goal) {
    say('user', goal);
    const ac = new AbortController();
    abortRef.current = ac;
    setGuiding(true);
    setOpen(false);

    let mode = hasApiKey() ? 'ai' : 'offline';
    const history = [];
    let flow = null;
    let flowIdx = 0;

    if (mode === 'offline') {
      flow = matchFlow(goal);
      if (!flow) {
        say(
          'agent',
          "I'm running without an AI key, so I only know a few guides — try one of the suggestions below!"
        );
        finish();
        return;
      }
    }
    say('agent', 'Let me guide you step by step ✨');

    try {
      for (let n = 1; n <= MAX_STEPS; n++) {
        let s = null;

        if (mode === 'ai') {
          setThinking(true);
          try {
            s = await planNextStep({ goal, history, snapshot: takeSnapshot(), signal: ac.signal });
          } catch (err) {
            if (ac.signal.aborted) return;
            console.warn('AI planning failed, falling back to scripted mode:', err);
            flow = matchFlow(goal);
            if (!flow) {
              say(
                'agent',
                "Sorry — I couldn't reach my AI brain and I don't have an offline guide for that. Try one of the suggested questions!"
              );
              return;
            }
            mode = 'offline';
            say('agent', '⚠️ Switched to offline guide mode.');
          } finally {
            setThinking(false);
          }
        }

        if (mode === 'offline') {
          while (
            flowIdx < flow.steps.length &&
            history.some((h) => h.targetId === flow.steps[flowIdx].targetId)
          ) {
            flowIdx++;
          }
          if (flowIdx >= flow.steps.length) {
            say('agent', flow.successMessage);
            return;
          }
          s = { done: false, event: 'click', ...flow.steps[flowIdx] };
        }

        if (s.done) {
          say('agent', s.successMessage || '✅ Done!');
          return;
        }

        const el = await resolveTarget(s.targetId, { signal: ac.signal });
        if (!el) {
          say('agent', "Hmm, I lost track of the screen — let's start over. Ask me again!");
          return;
        }

        setStep({
          el,
          instruction: s.instruction,
          num: mode === 'offline' ? flowIdx + 1 : n,
          total: mode === 'offline' ? flow.steps.length : null,
        });
        await waitForEvent(el, s.event || 'click', ac.signal);
        setStep(null);

        history.push({ targetId: s.targetId, instruction: s.instruction });
        say('agent', `✔ ${s.instruction}`);

        if (mode === 'offline') {
          flowIdx++;
          if (flowIdx >= flow.steps.length) {
            say('agent', flow.successMessage);
            return;
          }
        }

        await waitForSettle({ signal: ac.signal });
      }
      say('agent', 'That took more steps than I expected — stopping here. Ask me again anytime!');
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.error(err);
        say('agent', 'Something went wrong on my side — sorry! Try asking again.');
      }
    } finally {
      finish();
    }
  }

  function finish() {
    setStep(null);
    setThinking(false);
    setGuiding(false);
    setOpen(true);
    abortRef.current = null;
  }

  function stop() {
    say('agent', 'Okay, I stopped the guide. Ask me anytime!');
    abortRef.current?.abort();
  }

  function ask(question) {
    const q = question.trim();
    if (!q || guiding) return;
    setInput('');
    startGuidance(q);
  }

  return (
    <>
      {step && (
        <Overlay
          target={step.el}
          instruction={step.instruction}
          stepNum={step.num}
          totalSteps={step.total}
        />
      )}

      {guiding && (
        <div className="guide-status" data-guide-ui>
          {thinking ? <span className="guide-spinner" /> : <span className="guide-status-dot" />}
          <span>
            {thinking
              ? 'Thinking…'
              : step
                ? `Step ${step.num}${step.total ? ` of ${step.total}` : ''}`
                : 'Watching…'}
          </span>
          <button className="guide-stop" onClick={stop}>
            Stop
          </button>
        </div>
      )}

      {open && !guiding && (
        <div className="guide-panel" data-guide-ui>
          <header className="guide-panel-head">
            <span className="guide-title">✨ Guide Agent</span>
            <span className={'guide-mode ' + (hasApiKey() ? 'ai' : 'offline')}>
              {hasApiKey() ? 'AI mode' : 'Offline mode'}
            </span>
            <button className="guide-close" onClick={() => setOpen(false)} aria-label="Close">
              ✕
            </button>
          </header>
          <div className="guide-messages">
            {messages.map((m, i) => (
              <div key={i} className={`guide-msg ${m.from}`}>
                {m.text}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          <div className="guide-chips">
            {flowSuggestions().map((s) => (
              <button key={s} className="guide-chip" onClick={() => ask(s)}>
                {s}
              </button>
            ))}
          </div>
          <form
            className="guide-input-row"
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="How do I…?"
              aria-label="Ask the guide agent"
            />
            <button type="submit" aria-label="Send">
              ➤
            </button>
          </form>
        </div>
      )}

      {!guiding && (
        <button
          className="guide-fab"
          data-guide-ui
          onClick={() => setOpen((o) => !o)}
          aria-label="Open guide agent"
        >
          ✨
        </button>
      )}
    </>
  );
}
