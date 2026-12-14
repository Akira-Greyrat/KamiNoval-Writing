import { ProjectShelfPage } from "../project-shelf-page";

interface TrashPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    demo?: string;
    item?: string;
  }>;
}

export default function TrashPage({ params, searchParams }: TrashPageProps) {
  return <ProjectShelfPage params={params} searchParams={searchParams} shelf="trash" />;
}
