import { useEffect, useMemo, useRef, useState } from "react";
import type { JSX, KeyboardEvent as ReactKeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BarChart3, CheckSquare, CornerDownLeft, Handshake, LayoutDashboard, Search, Settings, Sparkles, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCrm, formatCurrency } from "./crmStore";
import { guideOptions } from "./guideCatalog";

type PaletteItem = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  keywords: string;
  run: () => void;
};

const navTargets: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/contacts", label: "Contacts", icon: Users },
  { to: "/deals", label: "Deals", icon: Handshake },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/adoption", label: "AI Adoption", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings }
];

function matches(query: string, keywords: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (normalized.length === 0) {
    return true;
  }
  return normalized.split(/\s+/).every((term) => keywords.toLowerCase().includes(term));
}

export function CommandPalette(props: { open: boolean; onClose: () => void }): JSX.Element | null {
  const navigate = useNavigate();
  const { state } = useCrm();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const go = (to: string) => () => { navigate(to); props.onClose(); };
    const ask = (text: string) => () => { window.__askNimbus?.(text); props.onClose(); };
    const list: PaletteItem[] = [];

    for (const target of navTargets) {
      list.push({ id: `nav-${target.to}`, group: "Go to", label: target.label, hint: "Jump to page", icon: target.icon, keywords: `go to ${target.label} navigate page`, run: go(target.to) });
    }

    const trimmed = query.trim().toLowerCase();
    if (trimmed.length > 0) {
      for (const contact of state.contacts.slice(0, 40)) {
        list.push({ id: `contact-${contact.id}`, group: "Contacts", label: contact.name, hint: contact.company, icon: Users, keywords: `${contact.name} ${contact.company} ${contact.email} contact`, run: go("/contacts") });
      }
      for (const deal of state.deals.slice(0, 40)) {
        list.push({ id: `deal-${deal.id}`, group: "Deals", label: deal.name, hint: `${deal.company} · ${formatCurrency(deal.amount)}`, icon: Handshake, keywords: `${deal.name} ${deal.company} deal ${deal.stage}`, run: go("/deals") });
      }
      for (const task of state.tasks.slice(0, 40)) {
        list.push({ id: `task-${task.id}`, group: "Tasks", label: task.title, hint: task.account, icon: CheckSquare, keywords: `${task.title} ${task.account} task`, run: go("/tasks") });
      }
    }

    for (const option of guideOptions) {
      list.push({ id: `action-${option.key}`, group: "Actions", label: option.label, hint: `Guide · ${option.route}`, icon: Sparkles, keywords: `${option.label} ${option.detail} ${option.goal} do action guide`, run: ask(option.goal) });
    }

    list.push({ id: "presenter", group: "Actions", label: "Presenter mode", hint: "Golden-path demo scenarios · ⌘.", icon: Sparkles, keywords: "presenter demo scenarios pitch mode", run: () => { window.__togglePresenter?.(); props.onClose(); } });

    const filtered = list.filter((item) => matches(query, `${item.label} ${item.hint ?? ""} ${item.keywords}`));

    if (query.trim().length > 0) {
      filtered.unshift({
        id: "ask-ai",
        group: "Ask Nimbus AI",
        label: `Ask AI: “${query.trim()}”`,
        hint: "Let the agent figure it out",
        icon: Sparkles,
        keywords: query,
        run: ask(query.trim())
      });
    }

    return filtered;
  }, [query, state.contacts, state.deals, state.tasks, navigate, props]);

  // Reset on open + focus the input.
  useEffect(() => {
    if (props.open) {
      setQuery("");
      setActiveIndex(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [props.open]);

  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(0, items.length - 1)));
  }, [items.length]);

  if (!props.open) {
    return null;
  }

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (items.length === 0 ? 0 : (index + 1) % items.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (items.length === 0 ? 0 : (index - 1 + items.length) % items.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      items[activeIndex]?.run();
    } else if (event.key === "Escape") {
      event.preventDefault();
      props.onClose();
    }
  };

  let lastGroup = "";

  return (
    <div className="palette-backdrop" onClick={props.onClose} data-guide-ui="true">
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" onClick={(event) => event.stopPropagation()} onKeyDown={onKeyDown}>
        <div className="palette-input">
          <Search size={18} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
            placeholder="Search or ask Nimbus AI…"
            aria-label="Command palette search"
          />
          <span className="palette-esc">esc</span>
        </div>

        <div className="palette-results">
          {items.length === 0 ? (
            <div className="palette-empty">No results for “{query}”.</div>
          ) : (
            items.map((item, index) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              const Icon = item.icon;
              return (
                <div key={item.id}>
                  {showGroup ? <div className="palette-group">{item.group}</div> : null}
                  <button
                    type="button"
                    className={index === activeIndex ? "palette-item active" : "palette-item"}
                    onMouseMove={() => setActiveIndex(index)}
                    onClick={item.run}
                  >
                    <Icon size={16} aria-hidden="true" className="palette-item-icon" />
                    <span className="palette-item-label">{item.label}</span>
                    {item.hint ? <span className="palette-item-hint">{item.hint}</span> : null}
                    {index === activeIndex ? <CornerDownLeft size={14} aria-hidden="true" className="palette-item-enter" /> : <ArrowRight size={14} aria-hidden="true" className="palette-item-enter dim" />}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="palette-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> select</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
