import { useState } from "react";
import type { FormEvent, JSX } from "react";
import type { GuideSessionState } from "./guideEngine";

export function GuideWidget(props: {
  state: GuideSessionState;
  onStart: (goal: string) => void;
  onStop: () => void;
}): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const [goal, setGoal] = useState("");
  const [lastQuery, setLastQuery] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedGoal = goal.trim();
    if (trimmedGoal.length === 0) {
      return;
    }

    setLastQuery(trimmedGoal);
    setGoal("");
    props.onStart(trimmedGoal);
  };

  return (
    <aside className="guide-widget" aria-label="AI guide chat">
      {isOpen && (
        <section className="guide-widget-panel" id="ai-guide-chat-panel" aria-label="AI guide chat">
          <div className="guide-widget-header">
            <AssistantAvatar />
            <div>
              <span className="guide-eyebrow">AI agent · online</span>
              <h2>Nimbus Agent</h2>
              <p>Watching the CRM you see now.</p>
            </div>
            <button className="guide-stop-button" type="button" onClick={props.onStop}>
              Stop
            </button>
          </div>

          <div className="guide-chat-log">
            <div className="chat-bubble agent">
              <strong>How can I help you?</strong>
              <p>Type anything you want done in the CRM and send it. I’ll guide the exact next click.</p>
            </div>
            {lastQuery.length > 0 ? (
              <div className="chat-bubble user">
                <p>{lastQuery}</p>
              </div>
            ) : null}
            <div className={`chat-bubble agent guide-status-card ${guideStatusTone(props.state)}`} role="status" aria-live="polite">
              <div>
                <strong>{guideStatusTitle(props.state)}</strong>
                <p>{guideStatusText(props.state)}</p>
              </div>
              {isThinkingState(props.state) ? <span className="thinking-dots" aria-hidden="true"><span /><span /><span /></span> : null}
            </div>
          </div>

          <form className="guide-goal-form" onSubmit={handleSubmit}>
            <input
              aria-label="Message AI guide"
              placeholder="Type anything…"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
            <button type="submit">Send</button>
          </form>
        </section>
      )}

      <button className="guide-widget-toggle" type="button" aria-label={isOpen ? "Close AI guide chat" : "Open AI guide chat"} aria-controls="ai-guide-chat-panel" aria-expanded={isOpen} onClick={() => setIsOpen((current) => !current)}>
        <AssistantAvatar compact />
        <span className="guide-widget-presence" aria-hidden="true" />
      </button>
    </aside>
  );
}

function AssistantAvatar(props: { compact?: boolean }): JSX.Element {
  return (
    <span className={props.compact ? "assistant-avatar compact" : "assistant-avatar"} aria-hidden="true">
      <span className="assistant-avatar-face">
        <span className="assistant-avatar-eyes" />
        <span className="assistant-avatar-smile" />
      </span>
    </span>
  );
}

function guideStatusText(state: GuideSessionState): string {
  switch (state.status) {
    case "idle":
      return "Message me what you want done in the CRM.";
    case "thinking":
      return "Reading the visible CRM state and choosing one next step.";
    case "guiding":
      return `Click the highlighted target: ${state.currentStep?.instruction ?? ""}`;
    case "transitioning":
      return "Waiting for the CRM to update before planning again.";
    case "done":
    case "blocked":
      return state.message;
    case "error":
      return state.error;
  }
}

function guideStatusTitle(state: GuideSessionState): string {
  switch (state.status) {
    case "idle":
      return "Ready when you are";
    case "thinking":
      return "Thinking";
    case "guiding":
      return "Follow the highlight";
    case "transitioning":
      return "Checking the page";
    case "done":
      return "Task complete";
    case "blocked":
      return "Needs help";
    case "error":
      return "Guide error";
  }
}

function guideStatusTone(state: GuideSessionState): "neutral" | "active" | "success" | "warning" | "danger" {
  switch (state.status) {
    case "thinking":
    case "guiding":
    case "transitioning":
      return "active";
    case "done":
      return "success";
    case "blocked":
      return "warning";
    case "error":
      return "danger";
    case "idle":
      return "neutral";
  }
}

function isThinkingState(state: GuideSessionState): boolean {
  return state.status === "thinking" || state.status === "transitioning";
}
