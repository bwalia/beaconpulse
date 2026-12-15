import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import type { ReactNode } from "react";

import { ArrowRightIcon } from "@/components/icons";
import {
  archivePath,
  buildArchiveTree,
  postDate,
  recentWeeks,
  relatedPages,
  relatedPosts,
  weekStart,
  ymd,
  type TocItem,
} from "@/lib/blog-archive";
import { RELATED_PAGE_RULES } from "@/lib/blog-related-pages";
import { CMS_BASE_PATH, type CmsKind, type CmsPostSummary } from "@/lib/cms";
import { ArchiveYearToggle, TableOfContents } from "./sidebar-client";

// The blog/article detail sidebar (Blog Sidebar Standard v1): On this page → Archive →
// Recent weeks → Full archive → Related links. Server components fed by the same cached
// CMS post index as the listings, so every count follows publish/unpublish through the
// existing revalidation. Colours are the brand tokens (brand-*) + the site's slate
// neutrals — never a literal brand.

/** Two columns on desktop (article | sidebar), stacked below lg. Width reserved up front. */
export function BlogLayout({ article, sidebar }: { article: ReactNode; sidebar: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 sm:px-10 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_288px] lg:gap-12 xl:max-w-7xl xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-16">
      {article}
      {sidebar}
    </div>
  );
}

const sectionHeading =
  "mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400";

function CountBadge({ count, label }: { count: number; label: string }) {
  return (
    <span
      aria-label={label}
      className="ml-auto shrink-0 rounded-full bg-slate-900/5 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600 dark:bg-white/10 dark:text-slate-300"
    >
      {count}
    </span>
  );
}

function itemClass(active: boolean) {
  return `flex min-h-11 flex-1 items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 motion-reduce:transition-none lg:min-h-9 ${
    active
      ? "bg-brand-50 font-medium text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"
      : "text-slate-700 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white"
  }`;
}

/** "On this page" as a collapsible block above the article body, below lg only. */
export async function MobileToc({ toc }: { toc: TocItem[] }) {
  if (toc.length < 2) return null;
  const t = await getTranslations("cms.sidebar");
  return (
    <details className="mt-10 rounded-xl border border-slate-900/10 lg:hidden dark:border-white/10">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-white">
        {t("onThisPage")}
      </summary>
      <TableOfContents items={toc} label={t("onThisPage")} className="px-2 pb-3" />
    </details>
  );
}

export async function BlogSidebar({
  kind,
  post,
  toc,
  posts,
}: {
  kind: CmsKind;
  post: CmsPostSummary;
  toc: TocItem[];
  posts: CmsPostSummary[];
}) {
  const t = await getTranslations("cms.sidebar");
  const format = await getFormatter();
  const base = CMS_BASE_PATH[kind];
  const now = new Date();

  const tree = buildArchiveTree(posts, now);
  const weeks = recentWeeks(posts, 4);
  const related = relatedPosts(post, posts, 5);
  const pages = relatedPages(post, RELATED_PAGE_RULES, 3);

  const current = postDate(post);
  const curYear = current?.getUTCFullYear();
  const curMonth = current ? current.getUTCMonth() + 1 : undefined;
  const curWeek = current ? ymd(weekStart(current)) : undefined;

  const utc = { timeZone: "UTC" } as const;
  const weekLabel = (start: string) =>
    t("weekOf", {
      date: format.dateTime(new Date(`${start}T00:00:00Z`), { ...utc, day: "numeric", month: "short", year: "numeric" }),
    });
  const monthLabel = (year: number, month: number) =>
    format.dateTime(new Date(Date.UTC(year, month - 1, 1)), { ...utc, month: "long", year: "numeric" });
  const monthName = (month: number) =>
    format.dateTime(new Date(Date.UTC(2000, month - 1, 1)), { ...utc, month: "long" });
  const countLabel = (count: number) => t("postCount", { count });

  return (
    <aside aria-label={t("label")} className="mt-16 border-t border-slate-900/10 pt-6 lg:mt-0 lg:border-t-0 lg:pt-0 dark:border-white/10">
      <div className="divide-y divide-slate-900/10 lg:sticky lg:top-28 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 dark:divide-white/10">
        {/* 1 · On this page */}
        {toc.length >= 2 && (
          <section className="pb-6">
            <h2 className={sectionHeading}>{t("onThisPage")}</h2>
            <TableOfContents items={toc} label={t("onThisPage")} />
          </section>
        )}

        {/* 2 · Archive */}
        {tree.years.length > 0 && (
          <section className="py-6 first:pt-0">
            <h2 className={sectionHeading}>{t("archive")}</h2>
            <nav aria-label={t("archive")}>
              <ul className="space-y-0.5">
                <li>
                  {tree.thisWeek.count > 0 ? (
                    <Link
                      href={archivePath(base, { week: tree.thisWeek.start })}
                      className={itemClass(curWeek === tree.thisWeek.start)}
                    >
                      <span className="flex flex-col">
                        <span>{t("thisWeek")}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{weekLabel(tree.thisWeek.start)}</span>
                      </span>
                      <CountBadge count={tree.thisWeek.count} label={countLabel(tree.thisWeek.count)} />
                    </Link>
                  ) : (
                    <span className={`${itemClass(false)} hover:bg-transparent`}>
                      <span className="flex flex-col">
                        <span>{t("thisWeek")}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{weekLabel(tree.thisWeek.start)}</span>
                      </span>
                      <CountBadge count={0} label={countLabel(0)} />
                    </span>
                  )}
                </li>
                <li>
                  {tree.thisMonth.count > 0 ? (
                    <Link
                      href={archivePath(base, { year: tree.thisMonth.year, month: tree.thisMonth.month })}
                      className={itemClass(curYear === tree.thisMonth.year && curMonth === tree.thisMonth.month)}
                    >
                      <span className="flex flex-col">
                        <span>{t("thisMonth")}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {monthLabel(tree.thisMonth.year, tree.thisMonth.month)}
                        </span>
                      </span>
                      <CountBadge count={tree.thisMonth.count} label={countLabel(tree.thisMonth.count)} />
                    </Link>
                  ) : (
                    <span className={`${itemClass(false)} hover:bg-transparent`}>
                      <span className="flex flex-col">
                        <span>{t("thisMonth")}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {monthLabel(tree.thisMonth.year, tree.thisMonth.month)}
                        </span>
                      </span>
                      <CountBadge count={0} label={countLabel(0)} />
                    </span>
                  )}
                </li>
              </ul>

              <ul className="mt-3 space-y-0.5">
                {tree.years.map((y) => (
                  <li key={y.year}>
                    <ArchiveYearToggle
                      id={`archive-${kind}-${y.year}`}
                      toggleLabel={t("toggleYear", { year: y.year })}
                      defaultOpen={y.year === curYear}
                      label={
                        <Link
                          href={archivePath(base, { year: y.year })}
                          aria-current={y.year === curYear ? "true" : undefined}
                          className={itemClass(y.year === curYear)}
                        >
                          <span>{y.year}</span>
                          <CountBadge count={y.count} label={countLabel(y.count)} />
                        </Link>
                      }
                    >
                      {y.months.map((m) => {
                        const active = y.year === curYear && m.month === curMonth;
                        return (
                          <li key={m.month}>
                            <Link
                              href={archivePath(base, { year: y.year, month: m.month })}
                              aria-current={active ? "true" : undefined}
                              className={itemClass(active)}
                            >
                              <span>{monthName(m.month)}</span>
                              <CountBadge count={m.count} label={countLabel(m.count)} />
                            </Link>
                          </li>
                        );
                      })}
                    </ArchiveYearToggle>
                  </li>
                ))}
              </ul>
            </nav>
          </section>
        )}

        {/* 3 · Recent weeks */}
        {weeks.length > 0 && (
          <section className="py-6 first:pt-0">
            <h2 className={sectionHeading}>{t("recentWeeks")}</h2>
            <nav aria-label={t("recentWeeks")}>
              <ul className="space-y-0.5">
                {weeks.map((w) => (
                  <li key={w.start}>
                    <Link
                      href={archivePath(base, { week: w.start })}
                      aria-current={w.start === curWeek ? "true" : undefined}
                      className={itemClass(w.start === curWeek)}
                    >
                      <span>{weekLabel(w.start)}</span>
                      <CountBadge count={w.count} label={countLabel(w.count)} />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </section>
        )}

        {/* 4 · Full archive */}
        <section className="py-6 first:pt-0">
          <h2 className={sectionHeading}>{t("fullArchive")}</h2>
          <Link
            href={archivePath(base)}
            className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-brand-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 lg:min-h-9 dark:text-brand-400"
          >
            {t("viewFullArchive")}
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </section>

        {/* 5 · Related links */}
        {(related.length > 0 || pages.length > 0) && (
          <section className="py-6 first:pt-0">
            <h2 className={sectionHeading}>{t("related")}</h2>
            <nav aria-label={t("related")}>
              <ul className="space-y-0.5">
                {related.map((p) => (
                  <li key={p.slug}>
                    <Link href={`${base}/${p.slug}`} className={`${itemClass(false)} leading-snug`}>
                      {p.title}
                    </Link>
                  </li>
                ))}
                {pages.map((pg) => (
                  <li key={pg.href}>
                    <Link href={pg.href} className={`${itemClass(false)} leading-snug`}>
                      {t(`pages.${pg.key}`)}
                      <ArrowRightIcon className="ml-auto h-4 w-4 shrink-0 text-slate-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </section>
        )}
      </div>
    </aside>
  );
}
