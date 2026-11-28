import Link from "next/link";
import { Activity, BarChart3, PlayCircle, User } from "lucide-react";

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-10">
      <header className="mb-8 border-b border-[#344139] pb-6">
        <p className="ce-kicker mb-3">Player workspace</p>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#f7f9f6]">Match control</h1>
        <p className="mt-2 max-w-xl text-sm text-[#b8c3bc]">
          Record matches, review local history, and manage player information.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.55fr)]">
        <Link href="/gametime" className="ce-panel-raised group min-h-56 p-6 md:p-8 flex flex-col justify-between no-underline">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="ce-kicker mb-3">Live scoring</p>
              <h2 className="text-xl md:text-2xl font-bold tracking-tight text-[#f7f9f6]">Start a match</h2>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#3d7459] bg-[#285d43] text-[#f7f9f6]">
              <PlayCircle size={22} />
            </div>
          </div>
          <div className="mt-10 flex items-end justify-between gap-4">
            <p className="max-w-md text-sm leading-6 text-[#b8c3bc]">
              Set match details, score points, and keep an undoable local record.
            </p>
            <span className="ce-primary flex min-w-32 items-center justify-center px-5">Open GameTime</span>
          </div>
        </Link>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <Link href="/profile" className="ce-panel group flex min-h-28 items-center gap-4 p-5 no-underline">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#344139] bg-[#202923] text-[#98a69d]">
              <User size={19} />
            </div>
            <div>
              <p className="text-sm font-bold text-[#f7f9f6]">Player profile</p>
              <p className="mt-1 text-xs text-[#98a69d]">Local player settings</p>
            </div>
          </Link>
          <Link href="/data" className="ce-panel group flex min-h-28 items-center gap-4 p-5 no-underline">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#344139] bg-[#202923] text-[#98a69d]">
              <BarChart3 size={19} />
            </div>
            <div>
              <p className="text-sm font-bold text-[#f7f9f6]">My Tennis</p>
              <p className="mt-1 text-xs text-[#98a69d]">Analytics coming later</p>
            </div>
          </Link>
        </div>
      </div>

      <section className="mt-4 ce-panel p-5">
        <div className="flex items-start gap-3">
          <Activity size={18} className="mt-0.5 text-[#98a69d]" />
          <div>
            <p className="text-sm font-bold text-[#f7f9f6]">Local match storage</p>
            <p className="mt-1 text-xs leading-5 text-[#98a69d]">
              Match data is stored on this device. Cloud backup and cross-device synchronization are not currently available.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
