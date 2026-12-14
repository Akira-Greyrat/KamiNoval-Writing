import { redirect } from "next/navigation";

interface CharacterDetailRedirectPageProps {
  params: Promise<{
    projectId: string;
    characterId: string;
  }>;
}

export default async function CharacterDetailRedirectPage({
  params,
}: CharacterDetailRedirectPageProps) {
  const { projectId, characterId } = await params;

  redirect(`/projects/${projectId}/characters?characterId=${characterId}`);
}
