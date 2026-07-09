import type { AgentDecision } from "./agent";
import type { ContactDraft } from "./crmStore";
import { appCapabilityList, guideGoalByKey } from "./guideCatalog";
import type { GuideOptionKey } from "./guideCatalog";

const namePart = "[A-Z][a-zA-Z.'-]+(?:\\s+[A-Z][a-zA-Z.'-]+){0,2}";
const nameFromRequest = [
  new RegExp(`\\badd\\s+(?:a\\s+)?(?:new\\s+)?contact\\s+(?:named|called)\\s+(${namePart})`),
  new RegExp(`\\b(?:contact|person)\\s+(?:named|called)\\s+(${namePart})`),
  new RegExp(`\\badd\\s+(${namePart})\\s+(?:as\\s+a\\s+contact|to\\s+(?:my\\s+)?contacts)`)
];

export function extractContactName(rawMessage: string): ContactDraft | undefined {
  const draft: ContactDraft = {};
  for (const pattern of nameFromRequest) {
    const match = rawMessage.match(pattern);
    if (match?.[1]) {
      draft.name = match[1].trim();
      break;
    }
  }
  const companyMatch = rawMessage.match(/\b(?:at|from|with)\s+([A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,2})/);
  if (companyMatch?.[1]) {
    draft.company = companyMatch[1].trim();
  }
  const emailMatch = rawMessage.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  if (emailMatch?.[0]) {
    draft.email = emailMatch[0];
  }
  return draft.name || draft.company || draft.email ? draft : undefined;
}

const explicitGuideIntent = /\b(demo|guide|show me|walk me|walkthrough|how do i|how to|where do i|where is|where are|can i|could i)\b/i;
const actionIntent = /\b(turn off|disable|enable|turn on|add|create|make|move|open|set|update|save|change|search|find|lookup|generate|invite|connect|remove)\b/i;

/** Snap free-form text to a canonical guide goal that the scripted flows recognize, or null. */
export function snapToCanonicalGoal(text: string): string | null {
  const key = classifyGuideKey(normalize(text));
  return key === null ? null : guideGoalByKey[key];
}

const autopilotIntent = /\b(do it for me|just do it|do it automatically|can you do it|could you do it|handle it|take care of it|for me|automatically)\b/i;

export function classifyScriptedAgent(rawMessage: string): AgentDecision {
  const message = normalize(rawMessage);
  const key = classifyGuideKey(message);

  if (key !== null) {
    const mode = autopilotIntent.test(message) ? "autopilot" : "coach";
    const contact = key === "add_contact" ? extractContactName(rawMessage) : undefined;
    return {
      message: mode === "autopilot" ? autopilotLaunchMessage(key) : friendlyLaunchMessage(key),
      action: contact
        ? { type: "walkthrough", goal: guideGoalByKey[key], mode, contact }
        : { type: "walkthrough", goal: guideGoalByKey[key], mode },
      source: "scripted"
    };
  }

  if (isCapabilityQuestion(message)) {
    return {
      message: `Here's what I can walk you through:\n${appCapabilityList}`,
      action: { type: "none" },
      source: "scripted"
    };
  }

  if (isOverviewQuestion(message)) {
    return {
      message:
        "Nimbus CRM is a sales workspace for contacts, deals, tasks, reports, and settings. Ask me how to do something and I'll guide you through it step by step.",
      action: { type: "none" },
      source: "scripted"
    };
  }

  return {
    message: "I can guide you through CRM tasks or answer questions about the app. Try “how do I add a contact?” or ask what I can do.",
    action: { type: "none" },
    source: "scripted"
  };
}

function autopilotLaunchMessage(key: GuideOptionKey): string {
  const labels: Record<GuideOptionKey, string> = {
    weekly_summary: "turn off the weekly summary emails",
    add_contact: "add the contact",
    move_deal: "move that deal to Negotiation",
    search_contacts: "open contact search",
    generate_report: "generate the report",
    invite_teammate: "invite a teammate",
    connect_slack: "connect Slack",
    create_task: "create the task"
  };
  return `On it — I'll ${labels[key]} for you. Watch along.`;
}

function friendlyLaunchMessage(key: GuideOptionKey): string {
  const messages: Record<GuideOptionKey, string> = {
    weekly_summary: "Sure — I'll show you how to turn off the weekly summary emails.",
    add_contact: "Happy to help — let me walk you through adding a contact.",
    move_deal: "Let's move that deal forward — follow the highlights.",
    search_contacts: "I'll show you where to search your contacts.",
    generate_report: "Let's generate that report together.",
    invite_teammate: "I'll walk you through inviting a teammate.",
    connect_slack: "Let's connect Slack — follow along.",
    create_task: "Sure — let me show you how to create a task."
  };
  return messages[key];
}

function classifyGuideKey(message: string): GuideOptionKey | null {
  if (!hasIntent(message)) {
    return null;
  }
  if (/\b(slack|integration|integrations)\b/.test(message)) {
    return "connect_slack";
  }
  if (/\b(report|reports|forecast|performance|generate)\b/.test(message)) {
    return "generate_report";
  }
  if (/\b(invite|teammate|team member|colleague|team)\b/.test(message)) {
    return "invite_teammate";
  }
  if (/\b(task|follow.?up|todo|to-do|reminder)\b/.test(message)) {
    return "create_task";
  }
  if (/\b(search|find|look ?up|filter)\b/.test(message) && /\b(contact|customer|company|people)\b/.test(message)) {
    return "search_contacts";
  }
  if (/\b(weekly|summary|digest|email|notification|notifications|unsubscribe)\b/.test(message)) {
    return "weekly_summary";
  }
  if (/\b(riley|contact|customer|lead|person)\b/.test(message)) {
    return "add_contact";
  }
  if (/\b(helioworks|deal|pipeline|negotiation|stage)\b/.test(message)) {
    return "move_deal";
  }
  return null;
}

function hasIntent(message: string): boolean {
  return explicitGuideIntent.test(message) || actionIntent.test(message);
}

function isCapabilityQuestion(message: string): boolean {
  return /\bwhat\b.*\b(can|do|actions|guides|things|help)\b/.test(message) || /\b(can|could) i do\b/.test(message);
}

function isOverviewQuestion(message: string): boolean {
  return /\b(what is|what does|what's|about|explain|tell me about)\b.*\b(app|crm|nimbus|this)\b/.test(message);
}

function normalize(message: string): string {
  return message
    .toLowerCase()
    .replaceAll("summery", "summary")
    .replaceAll("nofitification", "notification")
    .replaceAll("notificaction", "notification");
}
