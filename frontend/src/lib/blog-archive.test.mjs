// Unit tests for the pure blog-archive helpers: `npm test` (node:test, no extra deps).
// Imports the .ts source directly, so it needs Node's built-in type stripping (Node >= 22.18).
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addHeadingIds,
  archiveDates,
  buildArchiveTree,
  filterPosts,
  parseWeek,
  recentWeeks,
  relatedPages,
  relatedPosts,
  weekStart,
  ymd,
} from "./blog-archive.ts";

const post = (slug, publishedAt, { title = slug, tags = [], categories = [] } = {}) => ({
  slug,
  title,
  publishedAt,
  tags: tags.map((s) => ({ name: s, slug: s })),
  categories: categories.map((s) => ({ name: s, slug: s })),
});

test("weekStart is the Monday on or before the date, in UTC", () => {
  assert.equal(ymd(weekStart(new Date("2026-12-14T00:00:00Z"))), "2026-12-14"); // Monday
  assert.equal(ymd(weekStart(new Date("2026-12-20T23:59:59Z"))), "2026-12-14"); // Sunday
  assert.equal(ymd(weekStart(new Date("2026-12-21T00:00:00Z"))), "2026-12-21"); // next Monday
  assert.equal(ymd(weekStart(new Date("2027-01-01T12:00:00Z"))), "2026-12-28"); // across a year
});

test("parseWeek only accepts real Mondays", () => {
  assert.equal(parseWeek("2026-12-14"), "2026-12-14");
  assert.equal(parseWeek("2026-12-15"), null);
  assert.equal(parseWeek("2026-02-30"), null);
  assert.equal(parseWeek("2026-1-5"), null);
});

const posts = [
  post("a", "2026-12-15T09:00:00Z"),
  post("b", "2026-12-14T00:00:00Z"),
  post("c", "2026-12-13T23:59:00Z"), // Sunday → previous week, same month
  post("d", "2026-11-02T10:00:00Z"),
  post("e", "2025-07-21T10:00:00Z"),
  post("draft", null),
];

test("buildArchiveTree counts years, months, this week and this month", () => {
  const tree = buildArchiveTree(posts, new Date("2026-12-16T12:00:00Z"));
  assert.deepEqual(tree.thisWeek, { start: "2026-12-14", count: 2 });
  assert.deepEqual(tree.thisMonth, { year: 2026, month: 12, count: 3 });
  assert.deepEqual(tree.years, [
    { year: 2026, count: 4, months: [{ month: 12, count: 3 }, { month: 11, count: 1 }] },
    { year: 2025, count: 1, months: [{ month: 7, count: 1 }] },
  ]);
});

test("recentWeeks lists the newest weeks that have posts", () => {
  assert.deepEqual(recentWeeks(posts, 3), [
    { start: "2026-12-14", count: 2 },
    { start: "2026-12-07", count: 1 },
    { start: "2026-11-02", count: 1 },
  ]);
});

test("filterPosts matches the archive buckets", () => {
  assert.deepEqual(filterPosts(posts, { year: 2026, month: 12 }).map((p) => p.slug), ["a", "b", "c"]);
  assert.deepEqual(filterPosts(posts, { week: "2026-12-07" }).map((p) => p.slug), ["c"]);
  assert.equal(filterPosts(posts, {}).length, posts.length);
});

test("relatedPosts scores shared terms and title words, never pads, excludes current", () => {
  const cur = post("cur", "2026-12-01T00:00:00Z", { title: "Kubernetes uptime monitoring", tags: ["k8s"], categories: ["blog"] });
  const all = [
    cur,
    post("tag", "2026-01-01T00:00:00Z", { title: "Something else", tags: ["k8s"], categories: ["blog"] }),
    post("word-new", "2026-06-01T00:00:00Z", { title: "Monitoring at scale", categories: ["blog"] }),
    post("word-old", "2025-06-01T00:00:00Z", { title: "Better monitoring", categories: ["blog"] }),
    post("none", "2026-11-01T00:00:00Z", { title: "Pricing update", categories: ["blog"] }),
  ];
  // The section category is shared by every post, so it must not count.
  assert.deepEqual(relatedPosts(cur, all, 5, ["blog"]).map((p) => p.slug), ["tag", "word-new", "word-old"]);
  // Without ignoring it, every sibling would score — the bug the ignore list prevents.
  assert.ok(relatedPosts(cur, all, 5).some((p) => p.slug === "none"));
  assert.deepEqual(relatedPosts(post("x", null, { title: "zzz" }), all, 5, ["blog"]), []);
});

test("relatedPages only matches whole keywords", () => {
  const rules = [
    { key: "api", href: "/docs/api", keywords: ["api"] },
    { key: "status", href: "/docs/status-pages", keywords: ["status page"] },
  ];
  assert.deepEqual(relatedPages(post("p", null, { title: "Our public status page" }), rules).map((r) => r.key), ["status"]);
  assert.deepEqual(relatedPages(post("p", null, { title: "Rapid deploys" }), rules), []);
});

test("addHeadingIds slugs h2/h3, de-duplicates and keeps existing ids", () => {
  const { html, toc } = addHeadingIds(
    '<h2>Getting started</h2><p id="getting-started-2">x</p><h3>Getting started</h3>' +
      '<h2 id="custom">Kept</h2><h2>Getting &amp; started</h2><h4>Ignored</h4><h2>Getting started</h2>',
  );
  assert.deepEqual(
    toc.map((t) => [t.level, t.id, t.text]),
    [
      [2, "getting-started", "Getting started"],
      [3, "getting-started-3", "Getting started"],
      [2, "custom", "Kept"],
      [2, "getting-started-4", "Getting & started"],
      [2, "getting-started-5", "Getting started"],
    ],
  );
  assert.match(html, /<h2 id="getting-started">/);
  assert.match(html, /<h2 id="custom">Kept<\/h2>/);
  assert.match(html, /<h4>Ignored<\/h4>/);
});

test("archiveDates pins day-month-year for every locale", () => {
  assert.equal(archiveDates("en-US").day("2026-12-14"), "14 Dec 2026");
  assert.equal(archiveDates("en").monthYear(2026, 12), "December 2026");
  assert.equal(archiveDates("de").monthYear(2026, 12), "Dezember 2026");
  assert.match(archiveDates("ja").day("2026-12-14"), /^14 12月 2026$/);
  assert.match(archiveDates("es").day("2026-12-14"), /^14 dic\.? 2026$/);
});
