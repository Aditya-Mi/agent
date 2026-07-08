export type GuideOptionKey =
  | "weekly_summary"
  | "add_contact"
  | "move_deal"
  | "search_contacts"
  | "generate_report"
  | "invite_teammate"
  | "connect_slack"
  | "create_task";

export type GuideOption = {
  key: GuideOptionKey;
  goal: string;
  label: string;
  detail: string;
  route: string;
};

export const guideOptions: GuideOption[] = [
  {
    key: "weekly_summary",
    goal: "turn off weekly summary emails",
    label: "Turn off weekly emails",
    detail: "Settings → Notifications → Save preference",
    route: "Settings"
  },
  {
    key: "add_contact",
    goal: "add Riley Novak as a contact",
    label: "Add a contact",
    detail: "Contacts → Add contact → Save",
    route: "Contacts"
  },
  {
    key: "move_deal",
    goal: "move HelioWorks rollout to Negotiation",
    label: "Move a deal stage",
    detail: "Deals → HelioWorks rollout → Move",
    route: "Deals"
  },
  {
    key: "search_contacts",
    goal: "search contacts",
    label: "Search contacts",
    detail: "Contacts → Search by name or company",
    route: "Contacts"
  },
  {
    key: "generate_report",
    goal: "generate a pipeline report",
    label: "Generate a report",
    detail: "Reports → Choose filters → Generate",
    route: "Reports"
  },
  {
    key: "invite_teammate",
    goal: "invite a teammate",
    label: "Invite a teammate",
    detail: "Settings → Team → Invite teammate",
    route: "Settings"
  },
  {
    key: "connect_slack",
    goal: "connect Slack",
    label: "Connect Slack",
    detail: "Settings → Integrations → Connect Slack",
    route: "Settings"
  },
  {
    key: "create_task",
    goal: "create a new task",
    label: "Create a task",
    detail: "Tasks → New task",
    route: "Tasks"
  }
];

export const guideGoalByKey: Record<GuideOptionKey, string> = {
  weekly_summary: "turn off weekly summary emails",
  add_contact: "add Riley Novak as a contact",
  move_deal: "move HelioWorks rollout to Negotiation",
  search_contacts: "search contacts",
  generate_report: "generate a pipeline report",
  invite_teammate: "invite a teammate",
  connect_slack: "connect Slack",
  create_task: "create a new task"
};

export const appCapabilityList = guideOptions
  .map((option) => `- ${option.label}: ${option.detail}`)
  .join("\n");
