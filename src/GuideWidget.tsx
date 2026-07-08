import { useState } from "react";
import type { FormEvent, JSX } from "react";
import type { GuideSessionState } from "./guideEngine";

type ChatMessage = {
  id: number;
  role: "agent" | "user";
  text: string;
};

type ChatAgentReply = {
  message: string;
  guideGoal: string | null;
};

const openRouterModel = import.meta.env.VITE_OPENROUTER_MODEL || "xiaomi/mimo-v2.5";
const openRouterChatEndpoint = (import.meta.env.VITE_OPENROUTER_CHAT_ENDPOINT || "/api/openrouter-chat").trim();
const explicitGuideIntentPattern = /\b(demo|guide|show me|walk me|walkthrough)\b/i;
const actionIntentPattern = /\b(turn off|disable|enable|add|create|move|open|set|update|save|change)\b/i;
const crmTargetPattern = /\b(contact|deal|notif\w*|nofit\w*|weekly|summ\w*|settings|task|report|email)\b/i;
const weeklySummaryGuideGoal = "turn off weekly summary emails";
const addContactGuideGoal = "add Riley Novak as a contact";
const moveDealGuideGoal = "move HelioWorks rollout to Negotiation";
const guideAgentSystemPrompt = `You are Nimbus Agent inside a CRM workspace.
Choose which built-in guide should run from the user's message.
Return only valid JSON with this exact shape: {"message":"short user-facing sentence","guideGoal":"weekly_summary"|"add_contact"|"move_deal"|"none"}.
Use weekly_summary for notification, email, weekly report, weekly summary, or related typo requests.
Use add_contact for contact creation requests.
Use move_deal for HelioWorks, deal, pipeline, or negotiation requests.
Use none only for general chat.
Never emit XML, tool calls, function calls, markdown, code fences, or hidden reasoning.`;
const openRouterTimeoutMs = 5000;
const initialChatMessages: ChatMessage[] = [
  {
    id: 1,
    role: "agent",
    text: "How can I help you? Tell me what you need done in the CRM. I’ll guide the next click when action is needed."
  }
];

export function GuideWidget(props: {
  state: GuideSessionState;
  onStart: (goal: string) => void;
  onStop: () => void;
}): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const [goal, setGoal] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initialChatMessages);
  const [isReplying, setIsReplying] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedGoal = goal.trim();
    if (trimmedGoal.length === 0) {
      return;
    }

    setGoal("");
    setChatMessages((currentMessages) => [
      ...currentMessages,
      { id: Date.now(), role: "user", text: trimmedGoal }
    ]);

    setIsReplying(true);
    void requestOpenRouterChatReply(trimmedGoal).then((reply) => {
      if (reply.guideGoal !== null) {
        props.onStart(reply.guideGoal);
      }

      setChatMessages((currentMessages) => [
        ...currentMessages,
        { id: Date.now() + 1, role: "agent", text: reply.message }
      ]);
      setIsReplying(false);
    });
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

          <div className="guide-chat-log" role="log" aria-live="polite" aria-relevant="additions">
            {chatMessages.map((message) => (
              <div className={`chat-bubble ${message.role}`} key={message.id}>
                <p>{message.text}</p>
              </div>
            ))}
            {isReplying ? (
              <div className="chat-bubble agent typing">
                <span className="thinking-dots" aria-hidden="true"><span /><span /><span /></span>
                <p>Thinking…</p>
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
              disabled={isReplying}
              placeholder="Type anything…"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
            <button type="submit" disabled={isReplying}>Send</button>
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

async function requestOpenRouterChatReply(message: string): Promise<ChatAgentReply> {
  if (openRouterChatEndpoint.length === 0) {
    return fallbackChatReply(message);
  }

  const abortController = new AbortController();
  const timeoutId = window.setTimeout(() => abortController.abort(), openRouterTimeoutMs);

  try {
    const response = await fetch(openRouterChatEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: abortController.signal,
      body: JSON.stringify({
        model: openRouterModel,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: guideAgentSystemPrompt
          },
          {
            role: "user",
            content: message
          }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`OpenRouter chat request failed with HTTP ${response.status}.`);
    }

    const parsed: unknown = await response.json();
    return parseChatReply(parsed) ?? fallbackChatReply(message);
  } catch (error) {
    console.warn("OpenRouter chat unavailable; using local chat fallback.", error);
    return fallbackChatReply(message);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function parseChatReply(value: unknown): ChatAgentReply | null {
  if (!isRecord(value)) {
    return null;
  }

  if (typeof value.message === "string") {
    return parseAgentReplyContent(value.message);
  }

  const choices = value.choices;
  if (!Array.isArray(choices)) {
    return null;
  }

  const firstChoice = choices[0];
  if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
    return null;
  }

  const content = firstChoice.message.content;
  return typeof content === "string" ? parseAgentReplyContent(content) : null;
}

function parseAgentReplyContent(content: string): ChatAgentReply | null {
  if (/<\/?tool_call|<function=|<\/function>/i.test(content)) {
    return null;
  }

  const jsonText = extractJsonObject(content);
  if (jsonText === null) {
    const message = sanitizeChatReply(content);
    return message === null ? null : { message, guideGoal: null };
  }

  try {
    const parsed: unknown = JSON.parse(jsonText);
    if (!isRecord(parsed) || typeof parsed.message !== "string") {
      return null;
    }

    const message = sanitizeChatReply(parsed.message);
    if (message === null) {
      return null;
    }

    return {
      message,
      guideGoal: resolveGuideGoal(parsed.guideGoal)
    };
  } catch {
    return null;
  }
}

function extractJsonObject(content: string): string | null {
  const trimmedContent = content.trim();
  if (trimmedContent.startsWith("{") && trimmedContent.endsWith("}")) {
    return trimmedContent;
  }

  const startIndex = trimmedContent.indexOf("{");
  const endIndex = trimmedContent.lastIndexOf("}");
  return startIndex >= 0 && endIndex > startIndex ? trimmedContent.slice(startIndex, endIndex + 1) : null;
}

function resolveGuideGoal(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  switch (value.trim().toLowerCase()) {
    case "weekly_summary":
      return weeklySummaryGuideGoal;
    case "add_contact":
      return addContactGuideGoal;
    case "move_deal":
      return moveDealGuideGoal;
    case "none":
      return null;
    default:
      return classifyGuideGoalFallback(value);
  }
}

function sanitizeChatReply(reply: string): string | null {
  const trimmedReply = reply.trim();
  if (trimmedReply.length === 0 || /<\/?tool_call|<function=|<\/function>/i.test(trimmedReply)) {
    return null;
  }

  return trimmedReply;
}

function fallbackChatReply(message: string): ChatAgentReply {
  const guideGoal = classifyGuideGoalFallback(message);
  if (guideGoal !== null) {
    return {
      guideGoal,
      message: "I’ve got it — I’ll guide the next click now."
    };
  }

  return {
    guideGoal: null,
    message: "I can answer here, and when you ask for a CRM action I’ll guide it directly."
  };
}

function classifyGuideGoalFallback(message: string): string | null {
  const normalizedMessage = message.toLowerCase()
    .replaceAll("summery", "summary")
    .replaceAll("nofitification", "notification")
    .replaceAll("notificaction", "notification");

  if (/\b(riley|contact)\b/i.test(normalizedMessage)) {
    return addContactGuideGoal;
  }

  if (/\b(helioworks|deal|pipeline|negotiation)\b/i.test(normalizedMessage)) {
    return moveDealGuideGoal;
  }

  if (
    explicitGuideIntentPattern.test(normalizedMessage) ||
    (actionIntentPattern.test(normalizedMessage) && crmTargetPattern.test(normalizedMessage))
  ) {
    return weeklySummaryGuideGoal;
  }

  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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
