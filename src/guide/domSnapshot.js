// Serialize the interactive elements currently on screen into a compact
// description the LLM can plan against.

export function takeSnapshot() {
  const nodes = [...document.querySelectorAll('[data-guide-id]')];
  const elements = nodes
    .filter((el) => el.getClientRects().length > 0 && !el.closest('[data-guide-ui]'))
    .map((el) => {
      const tag = el.tagName.toLowerCase();
      const text = (
        el.getAttribute('aria-label') ||
        el.textContent ||
        el.getAttribute('placeholder') ||
        ''
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 60);

      const entry = { id: el.dataset.guideId, tag, text };
      if (tag === 'input') entry.value = el.value.slice(0, 40);
      if (tag === 'select') entry.value = el.value;
      if (el.getAttribute('role') === 'switch') {
        entry.state = el.getAttribute('aria-checked') === 'true' ? 'on' : 'off';
      }
      if (el.classList.contains('active')) entry.selected = true;
      return entry;
    });

  return {
    url: window.location.pathname,
    elements,
  };
}
