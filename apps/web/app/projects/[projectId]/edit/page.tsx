import { redirect } from "next/navigation";

interface ProjectEditPageProps {
  params: Promise<{
    projectId: string;
  }>;
}

export default async function ProjectEditPage({ params }: ProjectEditPageProps) {
  const { projectId } = await params;

  redirect(`/projects/${projectId}?mode=edit`);
}
