import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { brand } from "@/brand";
import {
  addHeadingIds,
  archivePath,
  filterPosts,
  parseMonth,
  parseWeek,
  parseYear,
  type ArchiveFilter,
} from "@/lib/blog-archive";
import { CMS_BASE_PATH, getAllPosts, getPost, getPostList, type CmsKind } from "@/lib/cms";
import { ARCHIVE_PER_PAGE, ArchiveListing } from "./archive";
import { BlogLayout, BlogSidebar } from "./sidebar";
import { MarketingPage, PostArticle, PostListing } from "./views";

// Route bodies shared by /blog and /articles, so the two sections can't drift. Each
// app/<section>/... page file is a one-line binding of these to its `kind`.

type SlugParams = { params: Promise<{ slug: string }> };
type PageParams = { params: Promise<{ page: string }> };

export async function listingMetadata(kind: CmsKind, page = 1): Promise<Metadata> {
  const t = await getTranslations("cms");
  const title = `${t(`${kind}.title`)} — ${brand.name}`;
  const path = page > 1 ? `${CMS_BASE_PATH[kind]}/page/${page}` : CMS_BASE_PATH[kind];
  return {
    title,
    description: t(`${kind}.subtitle`),
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: brand.name, url: path, title, description: t(`${kind}.subtitle`) },
  };
}

export async function ListingRoute({ kind, page = 1 }: { kind: CmsKind; page?: number }) {
  const list = await getPostList(kind, page);
  // Past the last page is a 404, not an empty grid (page 1 stays: it's the empty state).
  if (page > 1 && page > list.totalPages) notFound();
  return (
    <MarketingPage>
      <PostListing kind={kind} list={list} />
    </MarketingPage>
  );
}

/** Parse the /page/[page] segment. Page 1's canonical home is the section root. */
export async function pageNumber(kind: CmsKind, { params }: PageParams): Promise<number> {
  const { page } = await params;
  const n = Number(page);
  if (n === 1) permanentRedirect(CMS_BASE_PATH[kind]);
  if (!Number.isInteger(n) || n < 1) notFound();
  return n;
}

export async function postMetadata(kind: CmsKind, { params }: SlugParams): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(kind, slug);
  if (!post) return { title: brand.name };
  const path = `${CMS_BASE_PATH[kind]}/${post.slug}`;
  return {
    title: `${post.seoTitle} — ${brand.name}`,
    description: post.seoDescription,
    ...(post.seoKeywords && { keywords: post.seoKeywords }),
    alternates: { canonical: path },
    openGraph: {
      type: "article",
      siteName: brand.name,
      url: path,
      title: post.seoTitle,
      description: post.seoDescription,
      ...(post.publishedAt && { publishedTime: post.publishedAt }),
      ...(post.author && { authors: [post.author] }),
      ...(post.image && { images: [{ url: post.image }] }),
    },
    twitter: {
      card: post.image ? "summary_large_image" : "summary",
      title: post.seoTitle,
      description: post.seoDescription,
      ...(post.image && { images: [post.image] }),
    },
  };
}

export async function PostRoute({ kind, params }: { kind: CmsKind } & SlugParams) {
  const { slug } = await params;
  // The section's post index feeds the sidebar (archive counts, recent weeks, related
  // links); it's the same cached, webhook-busted CMS data the listings use.
  const [post, posts] = await Promise.all([getPost(kind, slug), getAllPosts(kind)]);
  if (!post) notFound();
  const { html, toc } = addHeadingIds(post.html);
  return (
    <MarketingPage>
      <BlogLayout
        article={<PostArticle kind={kind} post={post} html={html} toc={toc} />}
        sidebar={<BlogSidebar kind={kind} post={post} toc={toc} posts={posts} />}
      />
    </MarketingPage>
  );
}

// ── Archive (/<section>/archive[/yyyy[/mm]] and /<section>/archive/week/yyyy-mm-dd) ──

type ArchiveProps = {
  params: Promise<{ year?: string; month?: string; week?: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Parse + validate an archive URL against the live post list; 404 on anything invalid. */
async function resolveArchive(kind: CmsKind, { params, searchParams }: ArchiveProps) {
  const [{ year, month, week }, sp] = await Promise.all([params, searchParams]);
  const filter: ArchiveFilter = {};
  if (week !== undefined) {
    const w = parseWeek(week);
    if (!w) notFound();
    filter.week = w;
  }
  if (year !== undefined) {
    const y = parseYear(year);
    if (y === null) notFound();
    filter.year = y;
  }
  if (month !== undefined) {
    const m = parseMonth(month);
    if (m === null) notFound();
    filter.month = m;
  }

  const rawPage = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const page = rawPage === undefined ? 1 : Number(rawPage);
  if (!Number.isInteger(page) || page < 1) notFound();

  const posts = await getAllPosts(kind);
  const matching = filterPosts(posts, filter);
  const filtered = filter.year !== undefined || filter.week !== undefined;
  // A filter with no posts has nothing to show (and the sidebar never links to one).
  if (filtered && matching.length === 0) notFound();
  if (page > 1 && page > Math.ceil(matching.length / ARCHIVE_PER_PAGE)) notFound();

  const t = await getTranslations("cms");
  const format = await getFormatter();
  const utc = { timeZone: "UTC" } as const;
  let heading: string | null = null;
  if (filter.week) {
    heading = t("sidebar.weekOf", {
      date: format.dateTime(new Date(`${filter.week}T00:00:00Z`), { ...utc, day: "numeric", month: "short", year: "numeric" }),
    });
  } else if (filter.year !== undefined && filter.month !== undefined) {
    heading = format.dateTime(new Date(Date.UTC(filter.year, filter.month - 1, 1)), { ...utc, month: "long", year: "numeric" });
  } else if (filter.year !== undefined) {
    heading = String(filter.year);
  }
  const path = archivePath(CMS_BASE_PATH[kind], filter);
  return { filter, page, posts, matching, heading, path, t };
}

export async function archiveMetadata(kind: CmsKind, props: ArchiveProps): Promise<Metadata> {
  const { heading, page, path, matching, t } = await resolveArchive(kind, props);
  const archiveTitle = t("archive.title", { section: t(`${kind}.title`) });
  // The root layout's title template appends the brand.
  const title = `${heading ? `${heading} — ` : ""}${archiveTitle}`;
  const description = heading
    ? `${archiveTitle}: ${heading} (${t("archive.showing", { count: matching.length })}).`
    : t(`${kind}.subtitle`);
  const canonical = page > 1 ? `${path}?page=${page}` : path;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { type: "website", siteName: brand.name, url: canonical, title, description },
  };
}

export async function ArchiveRoute({ kind, ...props }: { kind: CmsKind } & ArchiveProps) {
  const { filter, page, posts, matching, heading } = await resolveArchive(kind, props);
  return (
    <MarketingPage>
      <ArchiveListing kind={kind} posts={posts} matching={matching} filter={filter} page={page} heading={heading} />
    </MarketingPage>
  );
}
