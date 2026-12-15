import { ArchiveRoute, archiveMetadata } from "@/components/cms/pages";

// Archive for one Monday-start week (yyyy-mm-dd = the Monday, UTC). Computed from the
// section's cached CMS post index (lib/cms.ts getAllPosts), so it follows publish and
// the /cms/revalidate webhook like every other CMS page.
export const revalidate = 3600;

type Props = {
  params: Promise<{ week: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateMetadata(props: Props) {
  return archiveMetadata("articles", props);
}

export default function Page(props: Props) {
  return <ArchiveRoute kind="articles" {...props} />;
}
