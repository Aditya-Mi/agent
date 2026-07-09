import { useEffect, useMemo, useRef, useState } from "react";
import type { JSX } from "react";
import { useNavigate } from "react-router-dom";
import { RotateCcw, X } from "lucide-react";
import type { GuideMode } from "./guideEngine";

type Scenario = {
  title: string;
  subtitle: string;
  run: () => void;
};

function isTyping(): boolean {
  const element = document.activeElement as HTMLElement | null;
  if (!element) {
    return false;
  }
  return element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.tagName === "SELECT" || element.isContentEditable;
}

/** A hands-free demo cockpit: ⌘. toggles it; number keys run golden-path scenarios. */
export function PresenterMode(props: {
  onStartGuide: (goal: string, mode?: GuideMode) => void;
  onReset: () => void;
}): JSX.Element | null {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  const scenarios = useMemo<Scenario[]>(() => [
    { title: "Self-serve support", subtitle: "Autopilot turns off weekly emails", run: () => props.onStartGuide("turn off weekly summary emails", "autopilot") },
    { title: "Guide a new rep", subtitle: "Coach: add a contact", run: () => props.onStartGuide("add Riley Novak as a contact", "coach") },
    { title: "Save time", subtitle: "Autopilot moves a deal to Negotiation", run: () => props.onStartGuide("move HelioWorks rollout to Negotiation", "autopilot") },
    { title: "Show the ROI", subtitle: "Open adoption analytics", run: () => navigate("/adoption") },
    { title: "Ask anything", subtitle: "Natural-language question", run: () => window.__askNimbus?.("how do I generate a pipeline report?") }
  ], [navigate, props]);

  useEffect(() => {
    window.__togglePresenter = () => setOpen((value) => !value);
    return () => { delete window.__togglePresenter; };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === ".") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (!openRef.current || isTyping()) {
        return;
      }
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      const index = Number(event.key);
      if (Number.isInteger(index) && index >= 1 && index <= scenarios.length) {
        event.preventDefault();
        scenarios[index - 1].run();
        return;
      }
      if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        props.onReset();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [scenarios, props]);

  if (!open) {
    return null;
  }

  return (
    <div className="presenter-panel" role="dialog" aria-label="Presenter scenarios">
      <div className="presenter-head">
        <div>
          <span className="presenter-eyebrow">Presenter</span>
          <strong>Golden-path scenarios</strong>
        </div>
        <button className="presenter-close" type="button" aria-label="Close presenter" onClick={() => setOpen(false)}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="presenter-list">
        {scenarios.map((scenario, index) => (
          <button className="presenter-item" type="button" key={scenario.title} onClick={scenario.run}>
            <kbd>{index + 1}</kbd>
            <div>
              <strong>{scenario.title}</strong>
              <span>{scenario.subtitle}</span>
            </div>
          </button>
        ))}
        <button className="presenter-item reset" type="button" onClick={props.onReset}>
          <kbd><RotateCcw size={13} aria-hidden="true" /></kbd>
          <div>
            <strong>Reset demo</strong>
            <span>Back to a clean slate — press R</span>
          </div>
        </button>
      </div>

      <div className="presenter-foot">
        <kbd>⌘.</kbd> toggle · <kbd>1</kbd>–<kbd>5</kbd> run · <kbd>R</kbd> reset · <kbd>esc</kbd> close
      </div>
    </div>
  );
}
