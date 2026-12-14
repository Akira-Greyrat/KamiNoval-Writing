import { redirect } from "next/navigation";

interface LocationDetailRedirectPageProps {
  params: Promise<{
    projectId: string;
    locationId: string;
  }>;
}

export default async function LocationDetailRedirectPage({
  params,
}: LocationDetailRedirectPageProps) {
  const { projectId, locationId } = await params;

  redirect(`/projects/${projectId}/locations?locationId=${locationId}`);
}
