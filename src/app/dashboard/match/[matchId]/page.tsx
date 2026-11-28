import Link from "next/link";

export default function DashboardMatchPage() {
  return (
    <section className="ce-panel mx-4 my-8 max-w-4xl md:mx-auto space-y-4 p-6">
      <h1 className="text-2xl font-bold text-white">Match Dashboard</h1>
      <p className="text-slate-400">Live match data is unavailable on this dashboard.</p>
      <Link href="/gametime" className="font-semibold text-[#c5f45b] underline">
        Open GameTime
      </Link>
    </section>
  );
}
