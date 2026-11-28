import Link from "next/link";

export default function ClaimMatchPage() {
  return (
    <section className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-2xl font-bold text-white">Claim Match</h1>
      <p className="text-slate-400">There is currently no account transfer service.</p>
      <Link href="/gametime" className="font-semibold text-emerald-400 underline">
        Open GameTime
      </Link>
    </section>
  );
}
