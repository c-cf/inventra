"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { logout, type User } from "@/lib/api";
import { hardNavigate } from "@/lib/hardNavigate";

type AppHeaderProps = {
  user: User | null;
};

type Section = { href: string; label: string; adminOnly?: boolean };

const SECTIONS: Section[] = [
  { href: "/products", label: "Products" },
  { href: "/stock", label: "Stock" },
  { href: "/orders", label: "Orders" },
  { href: "/users", label: "Users", adminOnly: true },
];

function isCurrent(pathname: string | null, href: string): boolean {
  return pathname === href || (pathname?.startsWith(`${href}/`) ?? false);
}

const sectionClass = "rounded-md px-3 py-1.5 text-sm transition-colors";
const currentClass = "bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100";
const otherClass =
  "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100";

export function AppHeader({ user }: AppHeaderProps) {
  const pathname = usePathname();
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function signOut() {
    setSignOutError(null);
    try {
      await logout(); // only the API can clear the httpOnly session cookie
    } catch {
      // Leaving now would look like a sign-out while the session is still valid.
      setSignOutError("Could not sign out. Check your connection and try again.");
      return;
    }
    hardNavigate("/login");
  }

  return (
    <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 sm:py-4">
        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/products" className="text-lg font-semibold tracking-tight">
            Inventra
          </Link>
          <div className="-mx-3 flex items-center gap-1 sm:mx-0">
            {SECTIONS.filter((section) => !section.adminOnly || user?.role === "admin").map(
              ({ href, label }) => {
                const current = isCurrent(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={current ? "page" : undefined}
                    className={`${sectionClass} ${current ? currentClass : otherClass}`}
                  >
                    {label}
                  </Link>
                );
              },
            )}
          </div>
        </nav>
        <div className="flex items-center gap-4 text-sm">
          {user && (
            <Link
              href="/account"
              className="flex items-center gap-2 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <span>{user.username}</span>
              <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs uppercase tracking-wide dark:bg-zinc-800">
                {user.role}
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Sign out
          </button>
        </div>
      </div>
      {signOutError && (
        <p role="alert" className="mx-auto max-w-5xl px-6 pb-3 text-sm text-red-600">
          {signOutError}
        </p>
      )}
    </header>
  );
}
