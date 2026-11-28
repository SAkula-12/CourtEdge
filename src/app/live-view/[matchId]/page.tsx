import Link from 'next/link';

export default function LiveAccessUnavailablePage() {
  return (
    <main className="mx-auto max-w-lg space-y-4 p-6">
      <h1 className="text-2xl font-bold text-white">Live spectator view</h1>
      <p className="text-sm text-slate-400">
        Live match links are unavailable. You can record a match in Gametime on this device.
      </p>
      <Link href="/gametime" className="text-sm font-semibold text-blue-300 underline">
        Open Gametime
      </Link>
    </main>
  );
}
