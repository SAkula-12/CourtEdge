import Link from "next/link";

export default function ClaimMatchPage() {
  return (
    <section className="ce-panel mx-4 my-8 max-w-md md:mx-auto space-y-4 p-6">
      <h1 className="text-2xl font-bold text-white">Claim Match</h1>
      <p className="text-slate-400">There is currently no account transfer service.</p>
      <Link href="/gametime" className="font-semibold text-[#c5f45b] underline">
        Open GameTime
      </Link>
    </section>
  );
}
