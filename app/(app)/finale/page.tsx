import { Finale } from "@/components/finale";
import { pageActor } from "@/lib/auth";
import { accessFor, certIdFor, shareIdFor } from "@/lib/finale-data";
import { getSite } from "@/lib/site";
import { baseUrl } from "@/lib/url";

export const metadata = { title: "Finale" };
export default async function Page() {
  const u = await pageActor("student"), a = await accessFor(u.id), base = await baseUrl();
  const shareId = a.card ? await shareIdFor(u.id) : null, c = a.certificate ? await certIdFor(u.id) : null, s = (await getSite()).settings.certificate;
  const linkedIn = c && `https://www.linkedin.com/profile/add?${new URLSearchParams({ startTask: "CERTIFICATION_NAME", name: s.event_title, organizationName: s.organisation, issueYear: String(c.issued_at.getFullYear()), issueMonth: String(c.issued_at.getMonth() + 1), certUrl: `${base}/verify/${c.cert_id}`, certId: c.cert_id })}`;
  return <Finale key={`${shareId}${c?.cert_id}`} base={base} shareId={shareId} cert={c && { cert_id: c.cert_id, issued_at: c.issued_at.toISOString(), linkedIn: linkedIn! }} />;
}
