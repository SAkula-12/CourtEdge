import Link from "next/link";

export default function DashboardMatchPage() {
  return (
    <section className="mx-auto max-w-4xl space-y-4 p-6">
      <h1 className="text-2xl font-bold text-white">Match Dashboard</h1>
      <p className="text-slate-400">Live match data is unavailable on this dashboard.</p>
      <Link href="/gametime" className="font-semibold text-emerald-400 underline">
        Open GameTime
      </Link>
    </section>
  );
}
