"use client";

import { useEffect, useSyncExternalStore } from "react";
import { CourtLink } from "@/lib/account-cache/CourtLink";
import { courtDestination, isCourtPath } from "@/lib/account-cache/paths";
import { usePathname } from "next/navigation";
import { House, BookOpen, ChartNoAxesColumn, CircleDot, UserRound, WifiOff, Sun, Moon, QrCode } from "lucide-react";

const destinations = [
  { label: "Home", href: "/", icon: House },
  { label: "GameTime", href: "/gametime", icon: CircleDot },
  { label: "My Tennis", href: "/data", icon: ChartNoAxesColumn },
  { label: "Learn", href: "/learn", icon: BookOpen },
  { label: "Profile", href: "/profile", icon: UserRound },
];

function subscribeOnline(change: () => void) {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
}

const systemTheme = "(prefers-color-scheme: light)";
const themeChange = "courtedge-theme-change";
const themeStorageKey = "courtedge-theme";

function subscribeTheme(change: () => void) {
  const media = window.matchMedia(systemTheme);
  media.addEventListener("change", change);
  window.addEventListener(themeChange, change);
  return () => {
    media.removeEventListener("change", change);
    window.removeEventListener(themeChange, change);
  };
}

function isLight() {
  const override = document.documentElement.dataset.theme;
  return override ? override === "light" : window.matchMedia(systemTheme).matches;
}

export function Navigation() {
  const pathname = usePathname();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const light = useSyncExternalStore(subscribeTheme, isLight, () => false);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(themeStorageKey);
      if (savedTheme === "light" || savedTheme === "dark") {
        document.documentElement.dataset.theme = savedTheme;
        window.dispatchEvent(new Event(themeChange));
      }
    } catch {
      // Keep the system theme when browser storage is unavailable.
    }
  }, []);

  return (
    <>
      <a href="#main-content" className="ce-skip">Skip to content</a>
      <div className="ce-shell">
        <CourtLink href="/" className="ce-brand" aria-label="CourtEdge home">
          <span className="ce-courtmark" aria-hidden="true" />
          CourtEdge
        </CourtLink>
        <nav className="ce-nav" aria-label="Primary">
          {destinations.map(({ label, href, icon: Icon }) => (
            <CourtLink key={href} href={href} aria-current={pathname === (isCourtPath(pathname) ? courtDestination(href) : href) ? "page" : href === "/data" && (pathname.startsWith("/data/") || pathname.startsWith("/account/court/history/")) ? "location" : undefined}>
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
            </CourtLink>
          ))}
        </nav>
        <div className="ce-shell-tools">
          {!online && <span className="ce-offline" role="status"><WifiOff size={16} aria-hidden="true" /> Offline</span>}
          <CourtLink
            href="/profile#founder-contact"
            className="hidden md:inline-flex text-xs ce-muted hover:underline"
            title="Love this app? Contact the owner"
          >
            Love this app? Contact the owner
          </CourtLink>
          <CourtLink
            href="/profile#tournament-qr"
            className="ce-theme"
            aria-label="Tournament QR Share"
            title="Share CourtEdge (Tournament QR)"
          >
            <QrCode size={18} aria-hidden="true" />
          </CourtLink>
          <button
            type="button"
            className="ce-theme"
            aria-label={light ? "Switch to dark theme" : "Switch to light theme"}
            title={light ? "Dark theme" : "Light theme"}
            onClick={() => {
              const nextTheme = isLight() ? "dark" : "light";
              document.documentElement.dataset.theme = nextTheme;
              localStorage.setItem(themeStorageKey, nextTheme);
              window.dispatchEvent(new Event(themeChange));
            }}
          >
            {light ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </>
  );
}
