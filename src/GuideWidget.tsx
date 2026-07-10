import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, JSX } from "react";
import { useLocation } from "react-router-dom";
import { ArrowRight, Check, Send, Sparkles, X } from "lucide-react";
import type { GuideMode, GuideSessionState } from "./guideEngine";
import { getSuggestedPrompts, runAgent } from "./agent";
import type { AgentMessage } from "./agent";
import { useCrm } from "./crmStore";
import { useGuideAnalytics } from "./guideAnalytics";
import { useOptionalOnboarding } from "./onboarding";

type ChatMessage = {
  id: string;
  role: "agent" | "user";
  text: string;
  at: number;
  streaming?: boolean;
};

type AvatarMode = "idle" | "listening" | "thinking" | "analyzing" | "pointing" | "celebrating" | "confused";

const thinkingPhases = ["Thinking…", "Reading the screen…", "Planning the steps…"];

const initialMessage: ChatMessage = {
  id: "greeting",
  role: "agent",
  text: "Hi, I'm Nimbus — your in-app guide. Ask me how to do anything in the CRM and I'll walk you through it, or just ask a question.",
  at: Date.now()
};

const routeLabels: Record<string, string> = {
  "/": "Dashboard",
  "/contacts": "Contacts",
  "/deals": "Deals",
  "/tasks": "Tasks",
  "/reports": "Reports",
  "/settings": "Settings"
};

export function GuideWidget(props: {
  state: GuideSessionState;
  onStart: (goal: string, mode?: GuideMode) => void;
  onStop: () => void;
}): JSX.Element {
  const location = useLocation();
  const { setContactDraft } = useCrm();
  const { recordQuestion } = useGuideAnalytics();
  const onboarding = useOptionalOnboarding();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage]);
  const [input, setInput] = useState("");
  const [awaiting, setAwaiting] = useState(false);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [preferredMode, setPreferredMode] = useState<GuideMode>("coach");
  const streamTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const prevStatusRef = useRef<GuideSessionState["status"]>(props.state.status);
  const logRef = useRef<HTMLDivElement | null>(null);

  const guideActive = props.state.status === "thinking" || props.state.status === "guiding" || props.state.status === "transitioning";

  const streamAgentMessage = useCallback((text: string) => {
    const id = `agent-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setMessages((current) => [...current, { id, role: "agent", text: "", at: Date.now(), streaming: true }]);

    let cursor = 0;
    if (streamTimerRef.current !== null) {
      window.clearInterval(streamTimerRef.current);
    }
    streamTimerRef.current = window.setInterval(() => {
      cursor += 3;
      if (cursor >= text.length) {
        setMessages((current) => current.map((message) => (message.id === id ? { ...message, text, streaming: false } : message)));
        if (streamTimerRef.current !== null) {
          window.clearInterval(streamTimerRef.current);
          streamTimerRef.current = null;
        }
        return;
      }
      const slice = text.slice(0, cursor);
      setMessages((current) => current.map((message) => (message.id === id ? { ...message, text: slice } : message)));
    }, 16);
  }, []);

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed.length === 0 || awaiting) {
        return;
      }

      // A new request supersedes any active/finished walkthrough so the overlay
      // clears and follow-ups always land.
      if (props.state.status !== "idle") {
        props.onStop();
      }

      const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: "user", text: trimmed, at: Date.now() };
      const nextMessages = [...messages, userMessage];
      setMessages(nextMessages);
      setInput("");
      setAwaiting(true);
      recordQuestion(trimmed);

      const history: AgentMessage[] = nextMessages
        .filter((message) => message.id !== "greeting")
        .slice(-8)
        .map((message) => ({ role: message.role === "agent" ? "assistant" : "user", content: message.text }));

      void runAgent({
        history,
        route: location.pathname,
        snapshotSummary: `Current screen: ${routeLabels[location.pathname] ?? "app"}.`
      }).then((decision) => {
        setAwaiting(false);
        streamAgentMessage(decision.message);
        if (decision.action.type === "walkthrough") {
          const action = decision.action;
          // Explicit "do it for me" wins; otherwise honor the toggle.
          const mode: GuideMode = action.mode === "autopilot" ? "autopilot" : preferredMode;
          // Only autopilot pre-fills the form from chat — in coach mode the user
          // fills the form themselves, so we never carry chat details into it.
          setContactDraft(mode === "autopilot" ? (action.contact ?? null) : null);
          window.setTimeout(() => {
            props.onStart(action.goal, mode);
            setIsOpen(false);
          }, 1150);
        }
      });
    },
    [awaiting, messages, location.pathname, streamAgentMessage, preferredMode, setContactDraft, recordQuestion, props]
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send(input);
  };

  // Once the user engages the assistant at all, retire the first-run nudge.
  useEffect(() => {
    if ((isOpen || guideActive) && onboarding && !onboarding.state.welcomed) {
      onboarding.markWelcomed();
    }
  }, [isOpen, guideActive, onboarding]);

  // Let the command palette (or anything) hand a query to the agent.
  useEffect(() => {
    window.__askNimbus = (text: string) => {
      setIsOpen(true);
      send(text);
    };
    return () => {
      delete window.__askNimbus;
    };
  }, [send]);

  // Phase cycling while awaiting the agent.
  useEffect(() => {
    if (!awaiting) {
      return;
    }
    setPhaseIndex(0);
    const timer = window.setInterval(() => setPhaseIndex((index) => index + 1), 1100);
    return () => window.clearInterval(timer);
  }, [awaiting]);

  // React to guide-session transitions: reopen chat with a completion message.
  useEffect(() => {
    const previous = prevStatusRef.current;
    const current = props.state.status;
    if (previous === current) {
      return;
    }
    prevStatusRef.current = current;

    // Any new transition cancels a pending "settle to idle" so it can't cancel a fresh walkthrough.
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    if (current === "done") {
      setIsOpen(true);
      streamAgentMessage(props.state.message || "All done! Anything else you'd like to do?");
      // Let the avatar celebrate briefly, then settle back to idle.
      resetTimerRef.current = window.setTimeout(() => props.onStop(), 4000);
    } else if (current === "blocked") {
      setIsOpen(true);
      streamAgentMessage(props.state.message || "I couldn't complete that one. Want to try something else?");
    } else if (current === "error") {
      setIsOpen(true);
      streamAgentMessage("Something interrupted that walkthrough. Let's try again.");
    }
  }, [props.state.status, props.state.message, streamAgentMessage, props]);

  // Autoscroll the chat log.
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [messages, awaiting]);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current !== null) {
        window.clearInterval(streamTimerRef.current);
      }
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const avatarMode = useMemo<AvatarMode>(() => {
    if (awaiting) return "thinking";
    if (props.state.status === "thinking" || props.state.status === "transitioning") return "analyzing";
    if (props.state.status === "guiding") return "pointing";
    if (props.state.status === "done") return "celebrating";
    if (props.state.status === "blocked" || props.state.status === "error") return "confused";
    return "idle";
  }, [awaiting, props.state.status]);

  const lastMessage = messages[messages.length - 1];
  const showSuggestions = !awaiting && !guideActive && lastMessage?.role === "agent" && !lastMessage.streaming;
  const suggestions = getSuggestedPrompts(location.pathname);

  const stopGuide = () => {
    props.onStop();
    setIsOpen(true);
  };

  return (
    <aside className="guide-widget" aria-label="AI assistant" data-guide-ui="true">
      {isOpen ? (
        <section className="guide-widget-panel" id="ai-guide-chat-panel" aria-label="Nimbus AI assistant">
          <div className="guide-widget-header">
            <AgentAvatar mode={avatarMode} />
            <div className="guide-widget-heading">
              <span className="guide-eyebrow">Nimbus AI · online</span>
              <h2>Assistant</h2>
              <p>{agentSubtitle(avatarMode, props.state)}</p>
            </div>
            {guideActive ? (
              <button className="guide-stop-button" type="button" onClick={props.onStop}>Stop</button>
            ) : null}
          </div>

          <div className="guide-chat-log" role="log" aria-live="polite" aria-relevant="additions" ref={logRef}>
            {messages.map((message) => (
              <div className="chat-message" key={message.id}>
                <div className={`chat-bubble ${message.role}`}>
                  <p>{message.text}{message.streaming ? <span className="stream-caret" aria-hidden="true" /> : null}</p>
                </div>
                <span className={`chat-meta ${message.role}`}>
                  {message.role === "user" ? <Check size={12} aria-hidden="true" /> : null}
                  {formatTime(message.at)}
                </span>
              </div>
            ))}

            {awaiting ? (
              <div className="chat-message">
                <div className="chat-bubble agent typing">
                  <span className="thinking-dots" aria-hidden="true"><span /><span /><span /></span>
                  <p>{thinkingPhases[Math.min(phaseIndex, thinkingPhases.length - 1)]}</p>
                </div>
              </div>
            ) : null}

            {showSuggestions ? (
              <div className="chat-suggestions">
                {suggestions.map((suggestion) => (
                  <button className="chip" type="button" key={suggestion} onClick={() => send(suggestion)}>
                    {suggestion}
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="mode-toggle" role="group" aria-label="Walkthrough mode">
            <button
              type="button"
              className={preferredMode === "coach" ? "mode-option active" : "mode-option"}
              aria-pressed={preferredMode === "coach"}
              onClick={() => setPreferredMode("coach")}
            >
              Show me
            </button>
            <button
              type="button"
              className={preferredMode === "autopilot" ? "mode-option active" : "mode-option"}
              aria-pressed={preferredMode === "autopilot"}
              onClick={() => setPreferredMode("autopilot")}
            >
              Do it for me
            </button>
          </div>

          <form className="guide-goal-form" onSubmit={handleSubmit}>
            <input
              aria-label="Message Nimbus AI"
              disabled={awaiting}
              placeholder={awaiting ? "Nimbus is thinking…" : "Ask me anything…"}
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <button type="submit" disabled={awaiting || input.trim().length === 0} aria-label="Send message">
              <Send size={16} aria-hidden="true" />
            </button>
          </form>
        </section>
      ) : null}

      {!isOpen && !guideActive && onboarding && !onboarding.state.welcomed ? (
        <button
          className="guide-nudge"
          type="button"
          onClick={() => { onboarding.markWelcomed(); setIsOpen(true); }}
        >
          <span className="guide-nudge-wave" aria-hidden="true">👋</span>
          <span>New here? I can guide you through anything — or do it for you.</span>
          <span className="guide-nudge-dismiss" role="button" aria-label="Dismiss" onClick={(event) => { event.stopPropagation(); onboarding.markWelcomed(); }}>×</span>
        </button>
      ) : null}

      {!isOpen && guideActive ? (
        <div className={`guide-hud ${props.state.mode === "autopilot" ? "autopilot" : ""}`} role="status">
          <AgentAvatar mode={avatarMode} compact />
          <div className="guide-hud-body">
            <strong>
              {props.state.mode === "autopilot" ? <span className="hud-tag">Autopilot</span> : null}
              {hudTitle(props.state)}
            </strong>
            <p>{hudText(props.state)}</p>
          </div>
          <button className="guide-hud-stop" type="button" aria-label="Stop walkthrough" onClick={stopGuide}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <button
        className="guide-widget-toggle"
        type="button"
        aria-label={isOpen ? "Close Nimbus AI" : "Open Nimbus AI"}
        aria-controls="ai-guide-chat-panel"
        aria-expanded={isOpen}
        onClick={() => { onboarding?.markWelcomed(); setIsOpen((current) => !current); }}
      >
        <AgentAvatar mode={isOpen ? "idle" : avatarMode} fab />
        <span className="guide-widget-presence" aria-hidden="true" />
      </button>
    </aside>
  );
}

function AgentAvatar(props: { mode: AvatarMode; compact?: boolean; fab?: boolean }): JSX.Element {
  const className = ["agent-avatar", props.compact ? "compact" : "", props.fab ? "fab" : ""].filter(Boolean).join(" ");
  return (
    <span className={className} data-mode={props.mode} aria-hidden="true">
      <span className="agent-avatar-aura" />
      <span className="agent-avatar-body">
        <span className="agent-avatar-antenna" />
        <span className="agent-avatar-face">
          <span className="agent-avatar-eye left" />
          <span className="agent-avatar-eye right" />
          <span className="agent-avatar-mouth" />
        </span>
      </span>
      {props.mode === "celebrating" ? <span className="agent-avatar-spark"><Sparkles size={14} aria-hidden="true" /></span> : null}
    </span>
  );
}

function agentSubtitle(mode: AvatarMode, state: GuideSessionState): string {
  switch (mode) {
    case "thinking":
      return "Thinking about your request…";
    case "analyzing":
      return "Reading the screen…";
    case "pointing":
      return "Follow the highlight on screen.";
    case "celebrating":
      return "Task complete 🎉";
    case "confused":
      return state.message || "I hit a snag.";
    default:
      return "Ready to help.";
  }
}

function hudTitle(state: GuideSessionState): string {
  const autopilot = state.mode === "autopilot";
  switch (state.status) {
    case "guiding":
      return autopilot ? "Doing it for you" : "Follow the highlight";
    case "thinking":
      return "Thinking…";
    case "transitioning":
      return "Checking the page…";
    default:
      return autopilot ? "Working on it" : "Guiding you";
  }
}

function hudText(state: GuideSessionState): string {
  if (state.status === "guiding" && state.currentStep) {
    return state.currentStep.instruction;
  }
  if (state.status === "transitioning") {
    return "Waiting for the screen to update.";
  }
  return "Planning your next step.";
}

function formatTime(timestamp: number): string {
  const delta = Date.now() - timestamp;
  if (delta < 60000) {
    return "now";
  }
  return new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
