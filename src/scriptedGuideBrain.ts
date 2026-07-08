import type { GuideBrain, GuideBrainContinueResult, GuideBrainRequest } from "./guideEngine";
import { normalizeGoal } from "./guideEngine";
import type { GuideSnapshot, GuideSnapshotElement } from "./guideSnapshot";

export type ScriptedGuideStep = GuideBrainContinueResult & {
  route: string | "*";
  destinationRoute?: string;
  revealsTargetId?: string;
  skipWhenTargetUnchecked?: boolean;
};

export type ScriptedGuideFlow = {
  id: string;
  matchPhrases: string[];
  doneMessage: string;
  steps: ScriptedGuideStep[];
  doneWhen?: (request: GuideBrainRequest) => boolean;
};

const scriptedFlows: ScriptedGuideFlow[] = [
  {
    id: "turn-off-weekly-summary",
    matchPhrases: [
      "turn off weekly",
      "turn off weekly summary",
      "turn off weekly summary emails",
      "turn off weekly summery",
      "disable weekly emails",
      "weekly report emails",
      "weekly summary emails",
      "weekly summery",
      "turn off notification",
      "turn off the notification",
      "turn off notifications",
      "disable notifications"
    ],
    doneMessage: "Weekly summary emails are now turned off.",
    doneWhen: (request) => hasCompletedTarget(request, "settings-save-notifications"),
    steps: [
      {
        status: "continue",
        route: "*",
        destinationRoute: "/settings",
        targetId: "sidebar-settings",
        instruction: "Open Settings from the sidebar.",
        expectedAction: "click"
      },
      {
        status: "continue",
        route: "/settings",
        revealsTargetId: "notifications-weekly-summary-toggle",
        targetId: "settings-tab-notifications",
        instruction: "Switch to the Notifications tab.",
        expectedAction: "click"
      },
      {
        status: "continue",
        route: "/settings",
        skipWhenTargetUnchecked: true,
        targetId: "notifications-weekly-summary-toggle",
        instruction: "Turn off the Weekly summary email toggle.",
        expectedAction: "click"
      },
      {
        status: "continue",
        route: "/settings",
        targetId: "settings-save-notifications",
        instruction: "Save the notification preference.",
        expectedAction: "click"
      }
    ]
  },
  {
    id: "add-contact",
    matchPhrases: [
      "add a contact",
      "add contact",
      "create a contact",
      "new contact"
    ],
    doneMessage: "Riley Novak has been added to contacts.",
    doneWhen: (request) =>
      hasCompletedTarget(request, "contact-form-save") ||
      hasSnapshotTarget(request.snapshot, "contact-riley-novak"),
    steps: [
      {
        status: "continue",
        route: "*",
        destinationRoute: "/contacts",
        targetId: "sidebar-contacts",
        instruction: "Open Contacts from the sidebar.",
        expectedAction: "click"
      },
      {
        status: "continue",
        route: "/contacts",
        revealsTargetId: "contact-form-save",
        targetId: "contacts-add",
        instruction: "Start a new contact.",
        expectedAction: "click"
      },
      {
        status: "continue",
        route: "/contacts",
        targetId: "contact-form-save",
        instruction: "Save Riley Novak’s prefilled contact.",
        expectedAction: "click"
      }
    ]
  },
  {
    id: "move-deal-to-negotiation",
    matchPhrases: [
      "move a deal to negotiation",
      "move deal to negotiation",
      "move helioworks to negotiation",
      "move helioworks rollout to negotiation",
      "move qualified deal to negotiation"
    ],
    doneMessage: "HelioWorks rollout is now in Negotiation.",
    doneWhen: (request) =>
      hasCompletedTarget(request, "deal-detail-move-negotiation") ||
      (findSnapshotElement(request.snapshot, "deals-stage-negotiation")?.text.includes("HelioWorks rollout") ?? false),
    steps: [
      {
        status: "continue",
        route: "*",
        destinationRoute: "/deals",
        targetId: "sidebar-deals",
        instruction: "Open Deals from the sidebar.",
        expectedAction: "click"
      },
      {
        status: "continue",
        route: "/deals",
        revealsTargetId: "deal-detail-move-negotiation",
        targetId: "deal-helioworks-rollout",
        instruction: "Open the HelioWorks rollout deal card.",
        expectedAction: "click"
      },
      {
        status: "continue",
        route: "/deals",
        targetId: "deal-detail-move-negotiation",
        instruction: "Move HelioWorks rollout into Negotiation.",
        expectedAction: "click"
      }
    ]
  }
];

export function createScriptedGuideBrain(): GuideBrain {
  return (request) => {
    const flow = findScriptedGuideFlow(request.goal);

    if (flow === null) {
      return { status: "blocked", reason: `No scripted guide matches "${request.goal}".` };
    }

    const lastStep = flow.steps[flow.steps.length - 1];
    if (flow.doneWhen?.(request) === true || (lastStep !== undefined && hasCompletedTarget(request, lastStep.targetId))) {
      return { status: "done", message: flow.doneMessage };
    }

    const nextStep = flow.steps.find((step) => shouldUseStep(request, step));

    if (nextStep === undefined) {
      return { status: "blocked", reason: `Scripted guide is blocked because no expected target is visible for "${flow.id}".` };
    }

    return toBrainStep(nextStep);
  };
}

export function findScriptedGuideFlow(goal: string): ScriptedGuideFlow | null {
  const normalizedGoal = normalizeScriptedText(goal);
  return scriptedFlows.find((flow) =>
    flow.matchPhrases.some((phrase) => normalizedGoal.includes(normalizeScriptedText(phrase)))
  ) ?? null;
}

function normalizeScriptedText(value: string): string {
  return normalizeGoal(value)
    .toLowerCase()
    .replaceAll("summery", "summary")
    .replaceAll("nofitification", "notification")
    .replaceAll("notificaction", "notification");
}

function findSnapshotElement(snapshot: GuideSnapshot, targetId: string): GuideSnapshotElement | null {
  return snapshot.elements.find((element) => element.id === targetId) ?? null;
}

function hasSnapshotTarget(snapshot: GuideSnapshot, targetId: string): boolean {
  return findSnapshotElement(snapshot, targetId) !== null;
}

function hasCompletedTarget(request: GuideBrainRequest, targetId: string): boolean {
  return request.completedSteps.some((step) => step.targetId === targetId);
}

function toBrainStep(step: ScriptedGuideStep): GuideBrainContinueResult {
  return {
    status: step.status,
    targetId: step.targetId,
    instruction: step.instruction,
    expectedAction: step.expectedAction,
    placement: step.placement,
    value: step.value
  };
}

function shouldUseStep(request: GuideBrainRequest, step: ScriptedGuideStep): boolean {
  if (hasCompletedTarget(request, step.targetId)) {
    return false;
  }

  if (step.destinationRoute === request.currentRoute) {
    return false;
  }

  if (step.revealsTargetId !== undefined && hasSnapshotTarget(request.snapshot, step.revealsTargetId)) {
    return false;
  }

  const target = findSnapshotElement(request.snapshot, step.targetId);
  if (step.skipWhenTargetUnchecked === true && target?.checked === false) {
    return false;
  }

  if (step.route !== "*" && step.route !== request.currentRoute) {
    return false;
  }

  return target !== null;
}
