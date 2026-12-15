/**
 * Pure helpers behind the blog/article sidebar and the archive pages: week/month/year
 * bucketing, related-post scoring and heading ids for the table of contents.
 *
 * No I/O and no React — everything here takes the post list the CMS layer already
 * fetched (lib/cms.ts → getAllPosts) and derives from it, so counts are always computed
 * from live data and follow the CMS cache/revalidation for free.
 *
 * Time zone: everything is bucketed in UTC (the CMS stores UTC timestamps), and weeks
 * start on MONDAY. Keep it that way — the archive routes, sidebar counts and labels all
 * assume the same boundaries.
 */

/** The subset of a post these helpers need. CmsPostSummary satisfies it. */
export interface ArchivePost {
  slug: string;
  title: string;
  publishedAt: string | null;
  tags: { name: string; slug: string }[];
  categories: { name: string; slug: string }[];
}

// ── Dates ────────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");

/** UTC midnight of the Monday on or before `date`. */
export function weekStart(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const daysSinceMonday = (d.getUTCDay() + 6) % 7; // Sun=0 → 6, Mon=1 → 0
  d.setUTCDate(d.getUTCDate() - daysSinceMonday);
  return d;
}

/** "yyyy-mm-dd" (UTC) — the week archive's URL key. */
export function ymd(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Zero-padded month for URLs: 3 → "03". */
export const mm = (month: number) => pad(month);

export function postDate(p: Pick<ArchivePost, "publishedAt">): Date | null {
  if (!p.publishedAt) return null;
  const d = new Date(p.publishedAt);
  return Number.isNaN(d.getTime()) ? null : d;
}

// ── Archive tree ─────────────────────────────────────────────────────────────

export interface ArchiveMonth {
  month: number; // 1–12
  count: number;
}
export interface ArchiveYear {
  year: number;
  count: number;
  months: ArchiveMonth[]; // newest first, only months with posts
}
export interface ArchiveTree {
  thisWeek: { start: string; count: number };
  thisMonth: { year: number; month: number; count: number };
  years: ArchiveYear[]; // newest first, only years with posts
}

export function buildArchiveTree(posts: ArchivePost[], now: Date = new Date()): ArchiveTree {
  const currentWeek = ymd(weekStart(now));
  const cy = now.getUTCFullYear();
  const cm = now.getUTCMonth() + 1;
  let weekCount = 0;
  let monthCount = 0;
  const years = new Map<number, Map<number, number>>();

  for (const p of posts) {
    const d = postDate(p);
    if (!d) continue;
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    if (ymd(weekStart(d)) === currentWeek) weekCount += 1;
    if (y === cy && m === cm) monthCount += 1;
    const months = years.get(y) ?? new Map<number, number>();
    months.set(m, (months.get(m) ?? 0) + 1);
    years.set(y, months);
  }

  return {
    thisWeek: { start: currentWeek, count: weekCount },
    thisMonth: { year: cy, month: cm, count: monthCount },
    years: [...years.entries()]
      .sort(([a], [b]) => b - a)
      .map(([year, months]) => {
        const list = [...months.entries()]
          .sort(([a], [b]) => b - a)
          .map(([month, count]) => ({ month, count }));
        return { year, count: list.reduce((s, m) => s + m.count, 0), months: list };
      }),
  };
}

/** The `n` most recent Monday-start weeks that contain posts, newest first. */
export function recentWeeks(posts: ArchivePost[], n = 4): { start: string; count: number }[] {
  const weeks = new Map<string, number>();
  for (const p of posts) {
    const d = postDate(p);
    if (!d) continue;
    const key = ymd(weekStart(d));
    weeks.set(key, (weeks.get(key) ?? 0) + 1);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .slice(0, n)
    .map(([start, count]) => ({ start, count }));
}

// ── Archive filters (route params) ───────────────────────────────────────────

export interface ArchiveFilter {
  year?: number;
  month?: number; // only with year
  week?: string; // Monday, "yyyy-mm-dd"
}

/** "2026" → 2026, anything else → null. */
export function parseYear(s: string): number | null {
  return /^\d{4}$/.test(s) ? Number(s) : null;
}

/** "03" → 3 (zero-padded only, so each month has one canonical URL), else null. */
export function parseMonth(s: string): number | null {
  if (!/^\d{2}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= 12 ? n : null;
}

/** A real calendar date that is a Monday, "yyyy-mm-dd", else null. */
export function parseWeek(s: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || ymd(d) !== s) return null;
  return ymd(weekStart(d)) === s ? s : null;
}

export function filterPosts<T extends ArchivePost>(posts: T[], f: ArchiveFilter): T[] {
  return posts.filter((p) => {
    if (f.year === undefined && f.week === undefined) return true;
    const d = postDate(p);
    if (!d) return false;
    if (f.week !== undefined && ymd(weekStart(d)) !== f.week) return false;
    if (f.year !== undefined && d.getUTCFullYear() !== f.year) return false;
    if (f.month !== undefined && d.getUTCMonth() + 1 !== f.month) return false;
    return true;
  });
}

/** Path (under the section's base) of an archive view. */
export function archivePath(base: string, f: ArchiveFilter = {}): string {
  if (f.week) return `${base}/archive/week/${f.week}`;
  if (f.year !== undefined && f.month !== undefined) return `${base}/archive/${f.year}/${mm(f.month)}`;
  if (f.year !== undefined) return `${base}/archive/${f.year}`;
  return `${base}/archive`;
}

// ── Related posts ────────────────────────────────────────────────────────────

const STOPWORDS = new Set(
  (
    "a an and are as at be but by can do does for from how in into is it its of on or our " +
    "so than that the their this to vs was we what when where which who why will with without " +
    "you your not no new use using get more most all any about after before over under up out"
  ).split(" "),
);

/** Lower-cased, de-duplicated meaningful words of a title. */
export function titleTokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w)),
  );
}

const termSlugs = (p: ArchivePost, ignore: ReadonlySet<string>) =>
  new Set([...p.tags, ...p.categories].map((t) => t.slug).filter((s) => !ignore.has(s)));

/**
 * Up to `n` other posts relevant to `current`: +3 per shared tag/category, +1 per shared
 * title word; ties go to the newer post. Posts that share nothing are dropped — never
 * pad with unrelated posts.
 *
 * `ignoreTerms` are term slugs every post in the list shares by construction — the
 * section's own category ("blog", "articles"), which is how the CMS splits the sections.
 * Counting it would score every sibling +3 and turn "related" into "most recent".
 */
export function relatedPosts<T extends ArchivePost>(
  current: ArchivePost,
  posts: T[],
  n = 5,
  ignoreTerms: Iterable<string> = [],
): T[] {
  const ignore = new Set(ignoreTerms);
  const terms = termSlugs(current, ignore);
  const words = titleTokens(current.title);
  const scored: { post: T; score: number; time: number }[] = [];
  for (const p of posts) {
    if (p.slug === current.slug) continue;
    let score = 0;
    for (const t of termSlugs(p, ignore)) if (terms.has(t)) score += 3;
    for (const w of titleTokens(p.title)) if (words.has(w)) score += 1;
    if (score > 0) scored.push({ post: p, score, time: postDate(p)?.getTime() ?? 0 });
  }
  return scored
    .sort((a, b) => b.score - a.score || b.time - a.time)
    .slice(0, n)
    .map((s) => s.post);
}

/** A configured internal page and the keywords that make it relevant to a post. */
export interface RelatedPageRule<K extends string = string> {
  key: K;
  href: string;
  keywords: string[];
}

/**
 * Up to `n` internal pages whose keywords actually appear in the post's tags, categories
 * or title (whole-word match). No match → empty.
 */
export function relatedPages<K extends string>(
  post: ArchivePost,
  rules: readonly RelatedPageRule<K>[],
  n = 3,
): RelatedPageRule<K>[] {
  const hay = ` ${[post.title, ...[...post.tags, ...post.categories].flatMap((t) => [t.name, t.slug])]
    .join(" ")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  return rules
    .filter((r) =>
      r.keywords.some((k) => hay.includes(` ${k.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `)),
    )
    .slice(0, n);
}

// ── Headings / table of contents ─────────────────────────────────────────────

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  "#39": "'",
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (m, e: string) => {
    const lower = e.toLowerCase();
    if (lower in ENTITIES) return ENTITIES[lower];
    if (lower.startsWith("#x")) return String.fromCodePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(Number(lower.slice(1)));
    return m;
  });
}

/** Plain text of an HTML fragment. */
export function htmlText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

const ID_ATTR = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

/**
 * Give every <h2>/<h3> in `html` a stable, unique id (keeping any id it already has;
 * duplicates get -2, -3, …) and return the rewritten HTML plus the TOC it implies.
 * Runs on the server, so the anchors work without JavaScript.
 */
export function addHeadingIds(html: string): { html: string; toc: TocItem[] } {
  const used = new Set<string>();
  // Reserve every id already present anywhere in the body so we never collide with one.
  for (const m of html.matchAll(/\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) used.add(m[1] ?? m[2]);

  const toc: TocItem[] = [];
  const out = html.replace(
    /<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1\s*>/gi,
    (whole, lvl: string, attrs: string | undefined, inner: string) => {
      const text = htmlText(inner);
      if (!text) return whole;
      const existing = attrs?.match(ID_ATTR);
      let id = existing ? (existing[1] ?? existing[2] ?? existing[3]) : "";
      let rewritten = whole;
      if (!id) {
        const base = slugify(text);
        id = base;
        for (let i = 2; used.has(id); i += 1) id = `${base}-${i}`;
        used.add(id);
        rewritten = `<h${lvl} id="${id}"${attrs ?? ""}>${inner}</h${lvl}>`;
      }
      toc.push({ id, text, level: Number(lvl) as 2 | 3 });
      return rewritten;
    },
  );
  return { html: out, toc };
}

// ── Date labels ──────────────────────────────────────────────────────────────

/**
 * Archive/sidebar date labels, always day-month-year ("14 Dec 2026", "December 2026")
 * in UTC — the same boundaries the buckets use. The ORDER is pinned for every locale
 * (a product decision: en-US must not flip to month-first, ja/zh/ko must not flip to
 * year-first); only the month NAME is localised. English uses en-GB names.
 */
export function archiveDates(locale: string) {
  const tag = /^en(\b|-|_|$)/i.test(locale) ? "en-GB" : locale;
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tag, { timeZone: "UTC", ...o });
  const dayFmt = fmt({ day: "numeric", month: "short", year: "numeric" });
  const monthYearFmt = fmt({ month: "long", year: "numeric" });
  const monthFmt = fmt({ month: "long" });
  const monthShortFmt = fmt({ month: "short" });
  // Pick the localised parts out and join them in our fixed order, dropping the
  // locale's own literals ("de", "年", ",") along with its ordering.
  const parts = (f: Intl.DateTimeFormat, d: Date) => {
    const out: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
    for (const p of f.formatToParts(d)) if (p.type !== "literal") out[p.type] = p.value;
    return out;
  };
  // ja/zh write the month as a bare number inside a date ("2026年12月14日" → "12"); use
  // the standalone month ("12月") there so the label still names the month.
  const monthName = (inDate: string | undefined, standalone: Intl.DateTimeFormat, d: Date) =>
    inDate && !/^\d+$/.test(inDate) ? inDate : standalone.format(d);
  const toDate = (d: Date | string) =>
    typeof d === "string" && !d.includes("T") ? new Date(`${d}T00:00:00Z`) : new Date(d);
  return {
    /** "14 Dec 2026" from a Date or a "yyyy-mm-dd" key. */
    day: (d: Date | string) => {
      const date = toDate(d);
      const p = parts(dayFmt, date);
      return `${p.day} ${monthName(p.month, monthShortFmt, date)} ${p.year}`;
    },
    /** "December 2026" */
    monthYear: (year: number, month: number) => {
      const date = new Date(Date.UTC(year, month - 1, 1));
      const p = parts(monthYearFmt, date);
      return `${monthName(p.month, monthFmt, date)} ${p.year}`;
    },
    /** "December" */
    month: (month: number) => monthFmt.format(new Date(Date.UTC(2000, month - 1, 1))),
  };
}
