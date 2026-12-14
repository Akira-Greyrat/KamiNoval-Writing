import { ProjectShelfPage } from "../project-shelf-page";

interface NotesPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    demo?: string;
    item?: string;
  }>;
}

export default function NotesPage({ params, searchParams }: NotesPageProps) {
  return <ProjectShelfPage params={params} searchParams={searchParams} shelf="notes" />;
}
