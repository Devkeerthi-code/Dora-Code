import { QuestionsEditor } from "@/components/master";
import { pageActor } from "@/lib/auth";
import { freshSettings } from "@/lib/site";
export default async function Page() {
  await pageActor("master");
  const s = await freshSettings();
  return <><h1 className="text-2xl">Feedback form</h1><QuestionsEditor initial={s.feedback} /></>;
}
