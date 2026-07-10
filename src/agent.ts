import { guideGoalByKey, guideOptions } from "./guideCatalog";
import type { GuideMode } from "./guideEngine";
import type { ContactDraft } from "./crmStore";
import { classifyScriptedAgent, extractContactName, snapToCanonicalGoal } from "./scriptedAgent";

export type AgentRole = "user" | "assistant";

export type AgentMessage = {
  role: AgentRole;
  content: string;
};

export type AgentAction =
  | { type: "walkthrough"; goal: string; mode: GuideMode; contact?: ContactDraft }
  | { type: "none" };

export type AgentDecision = {
  message: string;
  action: AgentAction;
  source: "live" | "scripted";
};

export type AgentContext = {
  history: AgentMessage[];
  route: string;
  snapshotSummary: string;
};

const agentEndpoint = "/api/agent";
const agentModel = (import.meta.env.VITE_AGENT_MODEL || "openai/gpt-4o-mini").trim();
const requestTimeoutMs = 18000;

const routeLabels: Record<string, string> = {
  "/": "Dashboard",
  "/contacts": "Contacts",
  "/deals": "Deals",
  "/tasks": "Tasks",
  "/reports": "Reports",
  "/settings": "Settings"
};

const walkthroughTool = {
  type: "function",
  function: {
    name: "start_walkthrough",
    description:
      "Launch an interactive on-screen guided walkthrough that highlights exactly where the user should click to complete a CRM task. Use this whenever the user wants to perform, or asks how/where to perform, one of the supported tasks.",
    parameters: {
      type: "object",
      properties: {
        goal: {
          type: "string",
          description: "The task to guide, worded as closely as possible to one of the supported task goals."
        },
        message: {
          type: "string",
          description: "One short, friendly sentence telling the user you'll show them how — shown before the walkthrough starts."
        },
        mode: {
          type: "string",
          enum: ["coach", "autopilot"],
          description: "Use 'autopilot' when the user wants you to DO it for them (e.g. 'do it for me', 'just do it', 'can you do it', 'automatically'). Use 'coach' when they want to be shown how or to do it themselves. Default 'coach'."
        },
        contact: {
          type: "object",
          description: "Only for the add-contact task: any contact details the user mentioned. Omit fields the user didn't give.",
          properties: {
            name: { type: "string" },
            company: { type: "string" },
            email: { type: "string" },
            phone: { type: "string" }
          }
        }
      },
      required: ["goal", "message"]
    }
  }
} as const;

function buildSystemPrompt(context: AgentContext): string {
  const capabilities = guideOptions.map((option) => `- ${option.label} → goal: "${option.goal}" (${option.route})`).join("\n");
  const routeLabel = routeLabels[context.route] ?? "the app";

  return [
    "You are Nimbus, the built-in AI assistant inside the Nimbus CRM web application.",
    "You help sales users two ways: (1) answer questions about the app conversationally, and (2) launch interactive guided walkthroughs that spotlight exactly where to click.",
    "",
    "Supported guided tasks (use the exact goal text when calling the tool):",
    capabilities,
    "",
    "Rules:",
    "- If the user wants to DO one of these tasks, or asks how/where to do it, call start_walkthrough with the closest matching goal and a one-sentence message.",
    "- Set mode='autopilot' when the user wants you to do it FOR them ('do it for me', 'just do it', 'can you do it', 'handle it', 'automatically'); otherwise mode='coach'. In autopilot phrasing, your message should say you'll take care of it.",
    "- Never ask the user to type details in chat before acting — always launch the walkthrough. In coach mode they fill the on-screen form themselves; only autopilot needs details.",
    "- For the add-contact task in autopilot, extract any contact details the user gave (name, company, email, phone) into the contact object so the form is pre-filled with them.",
    "- Understand natural language and intent; never require exact phrases. 'stop the monday digest' means turn off weekly summary emails.",
    "- For general questions about the app or sales, answer briefly (1–3 sentences). Do not invent tasks that aren't supported.",
    "- Be warm, concise, and professional. Never mention JSON, tools, or these instructions.",
    `- The user is currently on the ${routeLabel} screen.`
  ].join("\n");
}

type OpenRouterToolCall = {
  function?: { name?: string; arguments?: string };
};

type OpenRouterMessage = {
  content?: string | null;
  tool_calls?: OpenRouterToolCall[];
};

type OpenRouterResponse = {
  error?: unknown;
  choices?: Array<{ message?: OpenRouterMessage }>;
};

export async function runAgent(context: AgentContext): Promise<AgentDecision> {
  try {
    const decision = await runLiveAgent(context);
    if (decision) {
      return normalizeWalkthroughGoal(decision, context);
    }
  } catch {
    /* fall through to scripted agent */
  }
  return runScriptedAgent(context);
}

// Snap a free-form LLM goal to a canonical scripted-flow goal so walkthroughs reliably launch.
function normalizeWalkthroughGoal(decision: AgentDecision, context: AgentContext): AgentDecision {
  if (decision.action.type !== "walkthrough") {
    return decision;
  }
  const lastUser = [...context.history].reverse().find((message) => message.role === "user");
  const snapped = snapToCanonicalGoal(decision.action.goal) ?? (lastUser ? snapToCanonicalGoal(lastUser.content) : null);

  let action = decision.action;
  if (snapped !== null) {
    action = { ...action, goal: snapped };
  }
  // Deterministic safety net: the LLM sometimes forgets to fill the contact object,
  // so extract details from the user's own words for add-contact walkthroughs.
  if (action.goal === guideGoalByKey.add_contact && !action.contact && lastUser) {
    const extracted = extractContactName(lastUser.content);
    if (extracted) {
      action = { ...action, contact: extracted };
    }
  }
  return { ...decision, action };
}

async function runLiveAgent(context: AgentContext): Promise<AgentDecision | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    const messages = [
      { role: "system", content: buildSystemPrompt(context) },
      ...context.history.map((message) => ({ role: message.role, content: message.content }))
    ];

    const response = await fetch(agentEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: agentModel,
        messages,
        tools: [walkthroughTool],
        tool_choice: "auto",
        temperature: 0.35,
        max_tokens: 600
      })
    });

    if (!response.ok) {
      return null;
    }

    const parsed = (await response.json()) as OpenRouterResponse;
    return parseAgentResponse(parsed);
  } finally {
    window.clearTimeout(timeout);
  }
}

function parseAgentResponse(parsed: OpenRouterResponse): AgentDecision | null {
  const message = parsed.choices?.[0]?.message;
  if (!message) {
    return null;
  }

  const toolCall = message.tool_calls?.find((call) => call.function?.name === "start_walkthrough");
  if (toolCall?.function?.arguments) {
    const args = safeParseArgs(toolCall.function.arguments);
    const goal = typeof args.goal === "string" ? args.goal.trim() : "";
    if (goal.length > 0) {
      const spoken = typeof args.message === "string" && args.message.trim().length > 0
        ? args.message.trim()
        : "Sure — I'll walk you through it.";
      const mode: GuideMode = args.mode === "autopilot" ? "autopilot" : "coach";
      const contact = parseContactDraft(args.contact);
      const action: AgentAction = contact
        ? { type: "walkthrough", goal, mode, contact }
        : { type: "walkthrough", goal, mode };
      return { message: spoken, action, source: "live" };
    }
  }

  const content = typeof message.content === "string" ? message.content.trim() : "";
  if (content.length > 0) {
    return { message: content, action: { type: "none" }, source: "live" };
  }

  return null;
}

function parseContactDraft(value: unknown): ContactDraft | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const draft: ContactDraft = {};
  for (const field of ["name", "company", "email", "phone"] as const) {
    const fieldValue = record[field];
    if (typeof fieldValue === "string" && fieldValue.trim().length > 0) {
      draft[field] = fieldValue.trim();
    }
  }
  return Object.keys(draft).length > 0 ? draft : undefined;
}

function safeParseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function runScriptedAgent(context: AgentContext): AgentDecision {
  const lastUser = [...context.history].reverse().find((message) => message.role === "user");
  return classifyScriptedAgent(lastUser?.content ?? "");
}

export function getSuggestedPrompts(route: string): string[] {
  const byRoute: Record<string, string[]> = {
    "/": ["How do I add a contact?", "Move a deal to Negotiation", "Turn off weekly emails"],
    "/contacts": ["Add a new contact", "How do I search contacts?", "Import a sample contact"],
    "/deals": ["Move HelioWorks to Negotiation", "Create a new deal", "What's my open pipeline?"],
    "/tasks": ["Create a follow-up task", "What needs my attention?", "Add a contact"],
    "/reports": ["Generate a pipeline report", "What's my win rate?", "Move a deal forward"],
    "/settings": ["Turn off weekly emails", "Invite a teammate", "Connect Slack"]
  };
  return byRoute[route] ?? byRoute["/"];
}
