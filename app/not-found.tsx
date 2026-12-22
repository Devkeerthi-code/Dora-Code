import Link from "next/link";
export default function NotFound() {
  return <main className="mx-auto grid max-w-md gap-4 p-6 pt-20 text-center"><h1 className="text-3xl">This door doesn&apos;t go anywhere.</h1><p>The page may have moved, or it isn&apos;t open yet.</p><Link href="/" className="font-bold text-primary underline">Go to the home page</Link></main>;
}
