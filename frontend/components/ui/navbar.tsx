"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "./logo";

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="fixed top-2 z-30 w-full md:top-6">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Container Glassmorphism */}
        <div className="relative flex h-14 items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/90 px-4 shadow-xl shadow-black/20 backdrop-blur-md transition-all">
          {/* Site branding */}
          <div className="flex items-center gap-2.5">
            <Logo />
            <span className="text-sm font-semibold tracking-tight text-white hidden sm:inline-block">
              Rover
            </span>
          </div>

          {/* Nav links */}
          <ul className="flex items-center justify-end gap-2.5">
            <li>
              <Link
                href="/"
                className={`btn-sm rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-all ${
                  pathname === "/"
                    ? "bg-yellow-400 text-slate-950 shadow-xs hover:bg-yellow-300"
                    : "bg-slate-800/80 text-slate-200 shadow-sm backdrop-blur-sm hover:bg-slate-700 hover:text-white"
                }`}
              >
                Home
              </Link>
            </li>
            <li>
              <Link
                href="/dashboard"
                className={`btn-sm rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-all ${
                  pathname?.startsWith("/dashboard")
                    ? "bg-yellow-400 text-slate-950 shadow-xs hover:bg-yellow-300"
                    : "bg-slate-800/80 text-slate-200 shadow-sm backdrop-blur-sm hover:bg-slate-700 hover:text-white"
                }`}
              >
                Dashboard
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </header>
  );
}
