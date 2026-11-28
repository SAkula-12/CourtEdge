"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, BookOpen, BarChart2, PlayCircle, User, Wifi, WifiOff } from "lucide-react";

/* ---------- Offline Sync Indicator (Specification 4) ---------- */

function OfflineSyncIndicator() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const isOnline = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("online", onStoreChange);
      window.addEventListener("offline", onStoreChange);
      return () => {
        window.removeEventListener("online", onStoreChange);
        window.removeEventListener("offline", onStoreChange);
      };
    },
    () => navigator.onLine,
    () => true,
  );

  if (!mounted) {
    // Render a matching placeholder during SSR to prevent hydration mismatches
    return (
      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-800/50 border border-slate-700/50 opacity-0">
        <div className="w-4 h-4" />
      </div>
    );
  }

  if (isOnline) {
    return (
      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-[#344139] bg-[#171d19]" title="Device online">
        <Wifi size={16} className="text-[#98a69d]" />
        <span className="text-[11px] font-medium text-[#dfe7e1] hidden lg:inline">Online</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-[#344139] bg-[#171d19]" title="Device offline">
      <WifiOff size={16} className="text-[#e0b65a]" />
      <span className="text-[11px] font-medium text-[#e0b65a] hidden lg:inline">Offline</span>
    </div>
  );
}

/* ---------- Main Navigation ---------- */

export function Navigation() {
  const pathname = usePathname();

  const navItems = [
    { name: "Home", href: "/", icon: Home },
    { name: "Learn", href: "/learn", icon: BookOpen },
    { name: "My Tennis", href: "/data", icon: BarChart2 },
    { name: "Gametime", href: "/gametime", icon: PlayCircle },
    { name: "Profile", href: "/profile", icon: User },
  ];

  return (
    <>
      {/* Desktop Navigation */}
      <nav aria-label="Primary" className="hidden md:flex flex-col w-64 bg-[#101512] text-[#f7f9f6] h-screen fixed top-0 left-0 border-r border-[#344139] z-40">
        <div className="p-6 flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight">CourtEdge</h1>
          <OfflineSyncIndicator />
        </div>
        <div className="flex-1 px-4 space-y-2 mt-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center space-x-3 px-4 py-3 rounded-lg border transition-colors min-h-11 ${
                  isActive
                    ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                    : "border-transparent text-[#98a69d] hover:bg-[#171d19] hover:text-[#f7f9f6]"
                }`}
              >
                <Icon size={20} />
                <span className="font-medium">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile Navigation */}
      <nav aria-label="Primary" className="md:hidden fixed bottom-0 left-0 w-full bg-[#101512] border-t border-[#344139] pb-[env(safe-area-inset-bottom)] z-40">
        {/* Mobile offline indicator — thin bar above the nav */}
        <MobileOfflineBar />
        <div className="flex justify-around items-center h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${
                  isActive ? "text-[#c5f45b]" : "text-[#98a69d] hover:text-[#f7f9f6]"
                }`}
              >
                <Icon size={20} />
                <span className="text-[11px] font-medium">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

/* ---------- Mobile Offline Bar ---------- */

function MobileOfflineBar() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const isOnline = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("online", onStoreChange);
      window.addEventListener("offline", onStoreChange);
      return () => {
        window.removeEventListener("online", onStoreChange);
        window.removeEventListener("offline", onStoreChange);
      };
    },
    () => navigator.onLine,
    () => true,
  );

  if (!mounted || isOnline) return null;

  return (
    <div className="flex items-center justify-center gap-2 py-1.5 bg-[#202923] border-b border-[#344139]">
      <WifiOff size={12} className="text-[#e0b65a]" />
      <span className="text-[10px] font-semibold text-[#e0b65a] tracking-wide uppercase">Device Offline</span>
    </div>
  );
}
