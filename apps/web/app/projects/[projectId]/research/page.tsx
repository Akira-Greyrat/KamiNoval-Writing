import { ProjectShelfPage } from "../project-shelf-page";

interface ResearchPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    demo?: string;
    edit?: string;
    item?: string;
  }>;
}

export default function ResearchPage({ params, searchParams }: ResearchPageProps) {
  return <ProjectShelfPage params={params} searchParams={searchParams} shelf="research" />;
}
