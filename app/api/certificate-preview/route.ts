import { handler } from "@/lib/action";
import { requireActor } from "@/lib/auth";
import { certificateImage } from "@/lib/images";
import { settingsSchemas } from "@/lib/settings";
import { getSite } from "@/lib/site";
import { baseUrl } from "@/lib/url";

export const POST = handler(async (req) => {
  await requireActor("master");
  const { content } = await getSite(), excellent = new URL(req.url).searchParams.has("excellent");
  return certificateImage({ certId: "DC-SAMPLE", issued: new Date(), userId: "", name: "Your Name Here", usn: "1RV00XX000", course: "CSE", total: 1050, excellent, settings: settingsSchemas.certificate.parse(await req.json()), date: "Event date", logos: [content["img.logo_doracode"], content["img.logo_accelerate"]].filter(Boolean) }, `${await baseUrl()}/verify/DC-SAMPLE`);
});
