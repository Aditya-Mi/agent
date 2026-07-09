import { useEffect, useRef, useState } from "react";
import type { JSX } from "react";
import { MousePointer2 } from "lucide-react";
import type { GuideSessionState } from "./guideEngine";
import { findGuideTarget } from "./guideOverlay";

const moveDurationMs = 820;
const clickFlashMs = 260;

/**
 * Drives "autopilot" walkthroughs: an animated cursor glides to each highlighted
 * target and dispatches a real click, so the app responds while the user watches.
 */
export function AutopilotCursor(props: { state: GuideSessionState }): JSX.Element {
  const { state } = props;
  const [pos, setPos] = useState(() => ({
    x: typeof window === "undefined" ? 0 : window.innerWidth / 2,
    y: typeof window === "undefined" ? 0 : window.innerHeight * 0.82
  }));
  const [visible, setVisible] = useState(false);
  const [clicking, setClicking] = useState(false);
  const actedKeyRef = useRef<string>("");
  const timersRef = useRef<number[]>([]);

  const isAutopilot = state.mode === "autopilot";
  const targetId = state.currentStep?.targetId ?? "";
  const stepIndex = state.completedSteps.length;

  useEffect(() => {
    if (!isAutopilot) {
      setVisible(false);
      actedKeyRef.current = "";
      return;
    }

    if (state.status === "guiding" && targetId) {
      const key = `${stepIndex}:${targetId}`;
      if (actedKeyRef.current === key) {
        return;
      }
      actedKeyRef.current = key;

      const target = findGuideTarget(targetId);
      if (!target) {
        return;
      }
      const rect = target.getBoundingClientRect();
      setVisible(true);
      setPos({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

      const clickTimer = window.setTimeout(() => {
        setClicking(true);
        const liveTarget = findGuideTarget(targetId);
        if (liveTarget) {
          liveTarget.click();
        }
        const releaseTimer = window.setTimeout(() => setClicking(false), clickFlashMs);
        timersRef.current.push(releaseTimer);
      }, moveDurationMs);
      timersRef.current.push(clickTimer);
      return;
    }

    if (state.status === "done" || state.status === "blocked" || state.status === "error" || state.status === "idle") {
      setClicking(false);
      const hideTimer = window.setTimeout(() => setVisible(false), 700);
      timersRef.current.push(hideTimer);
    }
  }, [isAutopilot, state.status, targetId, stepIndex]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current = [];
    };
  }, []);

  return (
    <div
      className="autopilot-cursor"
      data-visible={visible}
      data-clicking={clicking}
      aria-hidden="true"
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
    >
      <span className="autopilot-cursor-ring" />
      <MousePointer2 size={22} className="autopilot-cursor-pointer" aria-hidden="true" />
      <span className="autopilot-cursor-label">Nimbus</span>
    </div>
  );
}
