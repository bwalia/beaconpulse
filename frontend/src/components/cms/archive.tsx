import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";

import {
  archivePath,
  buildArchiveTree,
  recentWeeks,
  type ArchiveFilter,
} from "@/lib/blog-archive";
import { CMS_BASE_PATH, type CmsKind, type CmsPostSummary } from "@/lib/cms";

// The full archive (Blog Sidebar Standard v1, section D): every post in a section with
// year / month / week filters. Filters are path segments and pagination is ?page=N, so
// every filtered view is a plain, crawlable, shareable link — no client JS.

export const ARCHIVE_PER_PAGE = 20;

function chipClass(active: boolean) {
  return `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 motion-reduce:transition-none sm:min-h-9 ${
    active
      ? "border-brand-600 bg-brand-50 font-medium text-brand-700 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-300"
      : "border-slate-900/10 text-slate-700 hover:bg-slate-900/5 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
  }`;
}

const countClass = "rounded-full bg-slate-900/5 px-1.5 text-xs tabular-nums dark:bg-white/10";

function withPage(path: string, page: number) {
  return page > 1 ? `${path}?page=${page}` : path;
}

/**
 * `posts` is the whole section (for the filter counts); `matching` is the filtered,
 * newest-first list and `page` the 1-based page of it to show (already range-checked).
 */
export async function ArchiveListing({
  kind,
  posts,
  matching,
  filter,
  page,
  heading,
}: {
  kind: CmsKind;
  posts: CmsPostSummary[];
  matching: CmsPostSummary[];
  filter: ArchiveFilter;
  page: number;
  /** Human label of the active filter ("March 2026", "Week of …"), or null for all posts. */
  heading: string | null;
}) {
  const t = await getTranslations("cms");
  const format = await getFormatter();
  const base = CMS_BASE_PATH[kind];
  const section = t(`${kind}.title`);
  const tree = buildArchiveTree(posts);
  const weeks = recentWeeks(posts, 4);
  const utc = { timeZone: "UTC" } as const;
  const weekLabel = (start: string) =>
    t("sidebar.weekOf", {
      date: format.dateTime(new Date(`${start}T00:00:00Z`), { ...utc, day: "numeric", month: "short", year: "numeric" }),
    });
  if (filter.week && !weeks.some((w) => w.start === filter.week)) {
    weeks.unshift({ start: filter.week, count: matching.length });
  }

  const totalPages = Math.max(1, Math.ceil(matching.length / ARCHIVE_PER_PAGE));
  const shown = matching.slice((page - 1) * ARCHIVE_PER_PAGE, page * ARCHIVE_PER_PAGE);
  const here = archivePath(base, filter);
  const selectedYear = tree.years.find((y) => y.year === filter.year);
  const pagerLink =
    "inline-flex min-h-11 items-center rounded-lg border border-slate-900/10 px-4 py-2 font-medium text-slate-700 transition-colors hover:bg-slate-900/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 motion-reduce:transition-none dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10";

  return (
    <div className="mx-auto w-full max-w-4xl px-6 sm:px-10">
      <nav aria-label={t("breadcrumb")} className="text-sm text-slate-500 dark:text-slate-400">
        <Link href="/" className="hover:text-slate-900 dark:hover:text-white">
          {t("home")}
        </Link>
        <span aria-hidden className="mx-2">/</span>
        <Link href={base} className="hover:text-slate-900 dark:hover:text-white">
          {section}
        </Link>
        {heading && (
          <>
            <span aria-hidden className="mx-2">/</span>
            <Link href={archivePath(base)} className="hover:text-slate-900 dark:hover:text-white">
              {t("archive.title", { section })}
            </Link>
          </>
        )}
      </nav>

      <header className="mt-6">
        <h1 className="text-balance text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
          {heading ?? t("archive.title", { section })}
        </h1>
        <p className="mt-4 text-lg text-slate-600 dark:text-slate-300">
          {heading ? t("archive.showing", { count: matching.length }) : t("archive.subtitle")}
        </p>
      </header>

      {tree.years.length > 0 && (
        <nav aria-label={t("archive.filters")} className="mt-10 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t("archive.year")}
            </span>
            <Link href={archivePath(base)} className={chipClass(!filter.year && !filter.week)}>
              {t("archive.all")}
              <span className={countClass}>{posts.length}</span>
            </Link>
            {tree.years.map((y) => (
              <Link
                key={y.year}
                href={archivePath(base, { year: y.year })}
                aria-current={filter.year === y.year && !filter.month ? "page" : undefined}
                className={chipClass(filter.year === y.year)}
              >
                {y.year}
                <span className={countClass}>{y.count}</span>
              </Link>
            ))}
          </div>

          {selectedYear && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-16 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t("archive.month")}
              </span>
              {selectedYear.months.map((m) => (
                <Link
                  key={m.month}
                  href={archivePath(base, { year: selectedYear.year, month: m.month })}
                  aria-current={filter.month === m.month ? "page" : undefined}
                  className={chipClass(filter.month === m.month)}
                >
                  {format.dateTime(new Date(Date.UTC(selectedYear.year, m.month - 1, 1)), { ...utc, month: "long" })}
                  <span className={countClass}>{m.count}</span>
                </Link>
              ))}
            </div>
          )}

          {weeks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-16 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t("archive.week")}
              </span>
              {weeks.map((w) => (
                <Link
                  key={w.start}
                  href={archivePath(base, { week: w.start })}
                  aria-current={filter.week === w.start ? "page" : undefined}
                  className={chipClass(filter.week === w.start)}
                >
                  {weekLabel(w.start)}
                  <span className={countClass}>{w.count}</span>
                </Link>
              ))}
            </div>
          )}
        </nav>
      )}

      {shown.length === 0 ? (
        <p className="mt-16 rounded-2xl border border-dashed border-slate-900/15 p-10 text-center text-slate-500 dark:border-white/15 dark:text-slate-400">
          {t("empty")}
        </p>
      ) : (
        <ul className="mt-10 divide-y divide-slate-900/10 border-y border-slate-900/10 dark:divide-white/10 dark:border-white/10">
          {shown.map((p) => {
            const chips = [...p.categories, ...p.tags].filter(
              (c, i, all) => all.findIndex((o) => o.slug === c.slug) === i,
            );
            return (
              <li key={p.uuid || p.slug} className="flex flex-col gap-2 py-5 sm:flex-row sm:items-baseline sm:gap-6">
                {p.publishedAt ? (
                  <time
                    dateTime={p.publishedAt}
                    className="shrink-0 text-sm tabular-nums text-slate-500 sm:w-32 dark:text-slate-400"
                  >
                    {format.dateTime(new Date(p.publishedAt), { ...utc, day: "numeric", month: "short", year: "numeric" })}
                  </time>
                ) : (
                  <span className="shrink-0 sm:w-32" />
                )}
                <div className="min-w-0">
                  <Link
                    href={`${base}/${p.slug}`}
                    className="text-lg font-semibold tracking-tight text-slate-900 hover:text-brand-700 focus:outline-none focus-visible:underline dark:text-white dark:hover:text-brand-400"
                  >
                    {p.title}
                  </Link>
                  {chips.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {chips.map((c) => (
                        <li
                          key={c.slug}
                          className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"
                        >
                          {c.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <nav aria-label={t("pagination")} className="mt-10 flex items-center justify-center gap-4 text-sm">
          {page > 1 && (
            <Link href={withPage(here, page - 1)} rel="prev" className={pagerLink}>
              {t("newer")}
            </Link>
          )}
          <span className="text-slate-500 dark:text-slate-400">{t("pageOf", { page, total: totalPages })}</span>
          {page < totalPages && (
            <Link href={withPage(here, page + 1)} rel="next" className={pagerLink}>
              {t("older")}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
