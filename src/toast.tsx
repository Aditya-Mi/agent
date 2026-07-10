import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";

export type ToastTone = "success" | "info" | "warning";

export type ToastAction = { label: string; onClick: () => void };

export type Toast = {
  id: number;
  tone: ToastTone;
  title: string;
  message?: string;
  action?: ToastAction;
};

type ToastInput = { tone?: ToastTone; title: string; message?: string; action?: ToastAction };

type ToastApi = {
  toast: (input: ToastInput) => void;
  dismiss: (id: number) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const autoDismissMs = 3800;

export function ToastProvider(props: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      idRef.current += 1;
      const id = idRef.current;
      const next: Toast = { id, tone: input.tone ?? "info", title: input.title, message: input.message, action: input.action };
      setToasts((current) => [...current, next].slice(-4));
      // Action toasts (e.g. Undo) linger a little longer so they're actionable.
      const timer = window.setTimeout(() => dismiss(id), input.action ? autoDismissMs + 3200 : autoDismissMs);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  const api = useMemo<ToastApi>(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {props.children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (api === null) {
    throw new Error("useToast must be used within a ToastProvider.");
  }
  return api;
}

function ToastViewport(props: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div className="toast-viewport" role="region" aria-label="Notifications" data-guide-ui="true">
      {props.toasts.map((toast) => {
        const Icon = toast.tone === "success" ? CheckCircle2 : toast.tone === "warning" ? TriangleAlert : Info;
        return (
          <div className={`toast ${toast.tone}`} key={toast.id} role="status">
            <Icon size={18} aria-hidden="true" className="toast-icon" />
            <div className="toast-body">
              <strong>{toast.title}</strong>
              {toast.message ? <p>{toast.message}</p> : null}
              {toast.action ? (
                <button
                  className="toast-action"
                  type="button"
                  onClick={() => { toast.action?.onClick(); props.onDismiss(toast.id); }}
                >
                  {toast.action.label}
                </button>
              ) : null}
            </div>
            <button className="toast-close" type="button" aria-label="Dismiss notification" onClick={() => props.onDismiss(toast.id)}>
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
