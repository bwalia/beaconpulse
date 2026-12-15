"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";

import type { TocItem } from "@/lib/blog-archive";

// The only interactive bits of the blog sidebar. Everything they render is also in the
// server HTML (links included), so the sidebar works and is crawlable without JS.

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * "On this page": links to the article's H2/H3 headings (ids added server-side), with
 * the section currently in view tracked by IntersectionObserver and marked
 * aria-current. Clicking scrolls smoothly (unless reduced motion) and updates the hash
 * without adding a history entry.
 */
export function TableOfContents({
  items,
  label,
  className = "",
}: {
  items: TocItem[];
  label: string;
  className?: string;
}) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const els = items
      .map((i) => document.getElementById(i.id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0 || typeof IntersectionObserver === "undefined") return;
    // The observer only says WHEN a heading crosses the reading line (40% down the
    // viewport); the active section is then the last heading above that line. Deriving it
    // from positions (not from which headings are "visible") keeps it right when
    // scrolling back up, where the section you're in has its heading off-screen.
    const observer = new IntersectionObserver(
      () => {
        const line = window.innerHeight * 0.4;
        let current: HTMLElement | undefined;
        for (const el of els) if (el.getBoundingClientRect().top <= line) current = el;
        setActive(current ? current.id : null);
      },
      // The band starts under the fixed site header and ends 60% down the viewport.
      { rootMargin: "-112px 0px -60% 0px", threshold: 0 },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [items]);

  function onClick(e: MouseEvent<HTMLAnchorElement>, id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    history.replaceState(history.state, "", `#${encodeURIComponent(id)}`);
    setActive(id);
  }

  return (
    <nav aria-label={label} className={className}>
      <ul className="space-y-0.5 text-sm">
        {items.map((item) => {
          const current = item.id === active;
          return (
            <li key={item.id} className={item.level === 3 ? "pl-4" : undefined}>
              <a
                href={`#${encodeURIComponent(item.id)}`}
                onClick={(e) => onClick(e, item.id)}
                aria-current={current ? "true" : undefined}
                className={`flex min-h-11 items-center rounded-md border-l-2 px-3 py-1.5 leading-snug transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 motion-reduce:transition-none lg:min-h-9 ${
                  current
                    ? "border-brand-600 bg-brand-50 font-medium text-brand-700 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-300"
                    : "border-transparent text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                }`}
              >
                {item.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * One year row of the archive tree: the year label (a server-rendered link, passed as
 * `label`) plus a chevron button that shows/hides its months. The months list is always
 * in the HTML (just `hidden`), so crawlers still see every month link.
 */
export function ArchiveYearToggle({
  id,
  label,
  toggleLabel,
  defaultOpen,
  children,
}: {
  id: string;
  label: ReactNode;
  toggleLabel: string;
  defaultOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label={toggleLabel}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 lg:h-9 lg:w-9 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
        >
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            fill="currentColor"
            className={`h-4 w-4 transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
          >
            <path
              fillRule="evenodd"
              d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.17 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
              clipRule="evenodd"
            />
          </svg>
        </button>
        {label}
      </div>
      <ul id={id} hidden={!open} className="ml-10 space-y-0.5 lg:ml-9">
        {children}
      </ul>
    </>
  );
}
