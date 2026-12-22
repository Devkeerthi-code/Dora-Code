import { Icon } from "@/components/icons";
import { certById } from "@/lib/finale-data";
export const metadata = { title: "Verify a certificate", robots: { index: false } };
export default async function Verify({ params }: { params: Promise<{ certId: string }> }) {
  const d = await certById((await params).certId);
  return <main className="mx-auto max-w-lg px-3 py-12"><div className="pocket grid justify-items-center gap-3 px-8 pt-9 pb-16 text-center">
    {d ? <><Icon name="bell" size={64} /><h1 className="text-3xl">{d.name}</h1><p className="text-lg">{d.excellent ? d.settings.excellence_heading : d.settings.heading}</p><p>{d.settings.event_title}</p><p>{d.date}</p><p className="rounded-full bg-[#1c7c4a] px-5 py-2 font-bold text-white">✓ Verified by {d.settings.organisation}</p><p className="text-sm">Certificate {d.certId}</p></>
      : <><h1 className="text-2xl">We couldn&apos;t find this certificate</h1><p>Check the ID on the certificate and try again.</p></>}
  </div></main>;
}
