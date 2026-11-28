import Link from 'next/link';

export default function LiveAccessUnavailablePage() {
  return (
    <div className="ce-panel mx-4 my-8 max-w-lg md:mx-auto space-y-4 p-6">
      <h1 className="text-2xl font-bold text-white">Live spectator view</h1>
      <p className="text-sm text-slate-400">
        Live match links are unavailable. You can record a match in Gametime on this device.
      </p>
      <Link href="/gametime" className="text-sm font-semibold text-[#c5f45b] underline">
        Open Gametime
      </Link>
    </div>
  );
}
