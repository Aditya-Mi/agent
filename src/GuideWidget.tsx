import { useState } from "react";
import type { FormEvent, JSX } from "react";
import type { GuideSessionState } from "./guideEngine";

const suggestedGoals = [
  "Turn off weekly summary emails",
  "Add Riley Novak as a contact",
  "Move HelioWorks rollout to Negotiation"
];

export function GuideWidget(props: {
  state: GuideSessionState;
  onStart: (goal: string) => void;
  onStop: () => void;
}): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const [goal, setGoal] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    props.onStart(goal);
  };

  return (
    <aside className="guide-widget" aria-label="Smart guide">
      <button className="guide-widget-toggle" type="button" onClick={() => setIsOpen((current) => !current)}>
        <span className="assistant-avatar compact" aria-hidden="true">AI</span>
        <span>Guide</span>
      </button>

      {isOpen && (
        <section className="guide-widget-panel">
          <div className="guide-widget-header">
            <span className="assistant-avatar" aria-hidden="true">AI</span>
            <div>
              <span className="guide-eyebrow">Smart guided agent</span>
              <h2>Nimbus Guide</h2>
            </div>
          </div>
          <form className="guide-goal-form" onSubmit={handleSubmit}>
            <input
              aria-label="Guide goal"
              placeholder="Tell the guide what you want to do"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
            <button type="submit">Start guide</button>
          </form>
          <div className="guide-suggestions" aria-label="Suggested guide goals">
            {suggestedGoals.map((suggestedGoal) => (
              <button key={suggestedGoal} type="button" onClick={() => setGoal(suggestedGoal)}>
                {suggestedGoal}
              </button>
            ))}
          </div>
          <button className="guide-stop-button" type="button" onClick={props.onStop}>
            Stop
          </button>
          <div className={`guide-status-card ${guideStatusTone(props.state)}`} role="status" aria-live="polite">
            <div>
              <strong>{guideStatusTitle(props.state)}</strong>
              <p>{guideStatusText(props.state)}</p>
            </div>
            {isThinkingState(props.state) ? <span className="thinking-dots" aria-hidden="true"><span /><span /><span /></span> : null}
          </div>
        </section>
      )}
    </aside>
  );
}

function guideStatusText(state: GuideSessionState): string {
  switch (state.status) {
    case "idle":
      return "Type a goal or choose a demo scenario.";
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
