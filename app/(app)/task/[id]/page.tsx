import { TaskView } from "@/components/task";
export const metadata = { title: "Mission" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <TaskView id={(await params).id} />; }
