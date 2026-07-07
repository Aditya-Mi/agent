// Low-level primitives the guide loop is built from.

const abortError = () => new DOMException('Guide aborted', 'AbortError');

// Find the element for a guide id, retrying while the UI renders it.
export async function resolveTarget(id, { timeout = 3000, signal } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw abortError();
    const el = document.querySelector(`[data-guide-id="${id}"]`);
    if (el && el.getClientRects().length > 0) return el;
    await new Promise((r) => setTimeout(r, 120));
  }
  return null;
}

// Resolve when the user fires `type` (click/change) on the element.
export function waitForEvent(el, type = 'click', signal) {
  return new Promise((resolve, reject) => {
    const onEvent = () => {
      cleanup();
      resolve();
    };
    const onAbort = () => {
      cleanup();
      reject(abortError());
    };
    const cleanup = () => {
      el.removeEventListener(type, onEvent, true);
      signal?.removeEventListener('abort', onAbort);
    };
    if (signal?.aborted) return onAbort();
    el.addEventListener(type, onEvent, true);
    signal?.addEventListener('abort', onAbort);
  });
}

// Resolve once the DOM has stopped mutating for `quiet` ms (route changes,
// modals opening, tabs switching), or after `max` ms regardless.
export function waitForSettle({ quiet = 400, max = 2000, signal } = {}) {
  return new Promise((resolve) => {
    let quietTimer;
    const observer = new MutationObserver(() => {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(done, quiet);
    });
    const maxTimer = setTimeout(done, max);

    function done() {
      observer.disconnect();
      clearTimeout(quietTimer);
      clearTimeout(maxTimer);
      signal?.removeEventListener('abort', done);
      resolve();
    }

    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    quietTimer = setTimeout(done, quiet);
    signal?.addEventListener('abort', done);
  });
}
