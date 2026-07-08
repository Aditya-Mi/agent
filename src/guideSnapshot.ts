export type GuideSnapshotElement = {
  id: string;
  tag: string;
  role: string;
  text: string;
  ariaLabel: string;
  placeholder: string;
  value: string;
  checked: boolean;
  disabled: boolean;
  visible: true;
  state: string[];
};

export type GuideSnapshot = {
  currentRoute: string;
  capturedAt: string;
  elements: GuideSnapshotElement[];
};

export function collectGuideSnapshot(root: ParentNode = document): GuideSnapshot {
  const elements = Array.from(root.querySelectorAll("[data-guide-id]"))
    .filter((element): element is HTMLElement => element instanceof HTMLElement)
    .filter(isVisibleElement)
    .map(toSnapshotElement)
    .filter((element): element is GuideSnapshotElement => element !== null);

  return {
    currentRoute: typeof window === "undefined" ? "" : window.location.pathname,
    capturedAt: new Date().toISOString(),
    elements
  };
}

function toSnapshotElement(element: HTMLElement): GuideSnapshotElement | null {
  const id = element.dataset.guideId?.trim() ?? "";

  if (id.length === 0) {
    return null;
  }

  const checked = isCheckedElement(element);
  const disabled = ("disabled" in element && Boolean(element.disabled)) || element.getAttribute("aria-disabled") === "true";
  const isFormTextElement = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
  const isValueElement = isFormTextElement || element instanceof HTMLSelectElement;

  return {
    id,
    tag: element.tagName.toLowerCase(),
    role: inferRole(element),
    text: (element.textContent ?? "").trim().replace(/\s+/g, " "),
    ariaLabel: (element.getAttribute("aria-label") ?? "").trim().replace(/\s+/g, " "),
    placeholder: isFormTextElement ? element.placeholder : "",
    value: isValueElement ? element.value : element.getAttribute("aria-valuenow") ?? "",
    checked,
    disabled,
    visible: true,
    state: collectState(element, checked, disabled)
  };
}

function isVisibleElement(element: HTMLElement): boolean {
  if (element.hidden) {
    return false;
  }

  const style = getComputedStyle(element);

  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0" && element.getClientRects().length > 0;
}

function inferRole(element: HTMLElement): string {
  const explicitRole = (element.getAttribute("role") ?? "").trim().replace(/\s+/g, " ");

  if (explicitRole.length > 0) {
    return explicitRole;
  }

  const tag = element.tagName.toLowerCase();

  if (element instanceof HTMLAnchorElement && element.hasAttribute("href")) {
    return "link";
  }

  if (element instanceof HTMLButtonElement) {
    return "button";
  }

  if (element instanceof HTMLInputElement) {
    if (element.type === "search") {
      return "searchbox";
    }

    if (element.type === "checkbox") {
      return "checkbox";
    }

    if (element.type === "radio") {
      return "radio";
    }

    if (["", "email", "number", "password", "search", "tel", "text", "url"].includes(element.type)) {
      return "textbox";
    }
  }

  if (element instanceof HTMLSelectElement) {
    return "combobox";
  }

  if (element instanceof HTMLTextAreaElement) {
    return "textbox";
  }

  return tag;
}


function isCheckedElement(element: HTMLElement): boolean {
  const isCheckedInput =
    element instanceof HTMLInputElement && (element.type === "checkbox" || element.type === "radio") && element.checked;

  return isCheckedInput || element.getAttribute("aria-checked") === "true" || element.getAttribute("aria-pressed") === "true";
}


function collectState(element: HTMLElement, checked: boolean, disabled: boolean): string[] {
  const state: string[] = [];

  if (disabled) {
    state.push("disabled");
  }

  if (element.getAttribute("aria-selected") === "true") {
    state.push("selected");
  }

  if (checked) {
    state.push("checked");
  }

  if (element.getAttribute("aria-expanded") === "true") {
    state.push("expanded");
  }

  const ariaCurrent = element.getAttribute("aria-current");
  if (ariaCurrent !== null && ariaCurrent !== "false") {
    state.push("current");
  }

  if (element.getAttribute("aria-pressed") === "true") {
    state.push("pressed");
  }

  if (((element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) && element.readOnly) || element.getAttribute("aria-readonly") === "true") {
    state.push("readonly");
  }

  if (
    ((element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) && element.required) ||
    element.getAttribute("aria-required") === "true"
  ) {
    state.push("required");
  }

  return state;
}

