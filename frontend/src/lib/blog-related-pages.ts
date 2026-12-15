import type { RelatedPageRule } from "./blog-archive";

/**
 * Internal pages the blog/article sidebar may suggest under "Related links" — only when
 * one of a rule's keywords appears in the post's tags, categories or title (see
 * relatedPages in blog-archive.ts). Configuration, not content: the pages are this app's
 * own docs, identical for every brand. Labels live in messages (cms.sidebar.pages.<key>).
 */
export const RELATED_PAGE_RULES = [
  {
    key: "monitors",
    href: "/docs/monitors",
    keywords: ["monitor", "monitors", "monitoring", "uptime", "http", "https", "ping", "tcp", "dns", "ssl", "tls", "certificate", "latency", "heartbeat", "cron"],
  },
  {
    key: "alerts",
    href: "/docs/alerts",
    keywords: ["alert", "alerts", "alerting", "notification", "notifications", "incident", "incidents", "on-call", "oncall", "pager", "slack", "telegram", "webhook"],
  },
  {
    key: "statusPages",
    href: "/docs/status-pages",
    keywords: ["status page", "status pages", "statuspage", "outage", "downtime", "sla"],
  },
  {
    key: "automation",
    href: "/docs/automation",
    keywords: ["automation", "terraform", "infrastructure as code", "ci", "cd", "devops", "gitops"],
  },
  {
    key: "api",
    href: "/docs/api",
    keywords: ["api", "rest", "sdk", "integration", "integrations"],
  },
] as const satisfies readonly RelatedPageRule[];

export type RelatedPageKey = (typeof RELATED_PAGE_RULES)[number]["key"];
