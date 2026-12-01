"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  ClipboardList,
  Clock3,
  FileChartColumn,
  KeyRound,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/(admin)/admin/actions";

const navigationItems = [
  { href: "/admin", label: "Overview", icon: FileChartColumn },
  { href: "/admin/appointments", label: "Appointments", icon: ClipboardList },
  { href: "/admin/patients", label: "Patients", icon: Users },
  { href: "/admin/reports", label: "Reports", icon: FileChartColumn },
  { href: "/admin/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/admin/settings", label: "Clinic settings", icon: Settings },
  { href: "/admin/availability", label: "Availability", icon: Clock3 },
  { href: "/admin/security", label: "Security", icon: KeyRound },
] as const;

export function AdminShell({
  children,
  user,
}: {
  children: ReactNode;
  user: { name: string; email: string };
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;

    const menuButton = menuButtonRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = requestAnimationFrame(() => {
      drawerRef.current
        ?.querySelector<HTMLElement>("[data-drawer-autofocus]")
        ?.focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        return;
      }

      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      const first = focusable.item(0);
      const last = focusable.item(focusable.length - 1);
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function closeOnHistoryNavigation() {
      setDrawerOpen(false);
    }

    const desktopBreakpoint = window.matchMedia("(min-width: 768px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setDrawerOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("popstate", closeOnHistoryNavigation);
    desktopBreakpoint.addEventListener("change", closeOnDesktop);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("popstate", closeOnHistoryNavigation);
      desktopBreakpoint.removeEventListener("change", closeOnDesktop);
      document.body.style.overflow = previousOverflow;
      if (!desktopBreakpoint.matches) menuButton?.focus();
    };
  }, [drawerOpen]);

  function navigationLinkClass(href: string) {
    const active = isActiveRoute(pathname, href);

    return `flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
      active
        ? "bg-[#16434c] font-semibold text-white"
        : "text-[#c8dce0] hover:bg-[#10333b]"
    }`;
  }

  function closeDrawer() {
    setDrawerOpen(false);
  }

  return (
    <div className="min-h-screen bg-background md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="hidden bg-[#07222b] px-5 py-6 text-white md:block md:min-h-screen">
        <Link href="/" className="display-font text-lg font-bold">
          Jeevan Raksha
        </Link>
        <p className="mt-1 text-sm text-[#9fc3c9]">Doctor / clinic admin</p>
        <AdminNavigation pathname={pathname} linkClassName={navigationLinkClass} />
      </aside>

      <div className="min-w-0">
        <header className="flex min-h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 md:hidden">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label={drawerOpen ? "Admin navigation open" : "Open admin navigation"}
            aria-expanded={drawerOpen}
            aria-controls="admin-mobile-navigation"
            onClick={() => setDrawerOpen(true)}
            className="grid size-11 shrink-0 place-items-center rounded-lg border border-border hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <Link href="/" className="display-font truncate text-base font-bold">
            Jeevan Raksha
          </Link>
          <span className="w-11 shrink-0" aria-hidden="true" />
        </header>

        {drawerOpen ? (
          <div
            className="fixed inset-0 z-50 bg-black/55 md:hidden"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeDrawer();
            }}
          >
            <div
              ref={drawerRef}
              id="admin-mobile-navigation"
              role="dialog"
              aria-modal="true"
              aria-labelledby="admin-drawer-title"
              className="flex h-full w-[min(20rem,calc(100vw-3rem))] flex-col bg-[#07222b] px-5 py-5 text-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p id="admin-drawer-title" className="display-font text-lg font-bold">
                    Jeevan Raksha
                  </p>
                  <p className="mt-1 text-sm text-[#9fc3c9]">Doctor / clinic admin</p>
                </div>
                <button
                  type="button"
                  data-drawer-autofocus
                  aria-label="Close admin navigation"
                  onClick={closeDrawer}
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-[#c8dce0] hover:bg-[#10333b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58d6c2]"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>

              <AdminNavigation
                pathname={pathname}
                linkClassName={navigationLinkClass}
                onNavigate={closeDrawer}
                className="mt-7"
              />

              <div className="mt-auto border-t border-white/15 pt-5">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-[#9fc3c9]">{user.email}</p>
                <form action={logoutAction} onSubmit={closeDrawer} className="mt-4">
                  <button
                    type="submit"
                    className="inline-flex min-h-11 w-full items-center gap-2 rounded-lg border border-white/20 px-3 text-sm font-medium text-white hover:bg-[#10333b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58d6c2]"
                  >
                    <LogOut aria-hidden="true" className="size-4" />
                    Sign out
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : null}

        <header className="hidden flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-6 py-4 md:flex">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              <LogOut aria-hidden="true" className="size-4" />
              Sign out
            </button>
          </form>
        </header>
        <main className="min-w-0 p-4 sm:p-8">{children}</main>
      </div>
    </div>
  );
}

function AdminNavigation({
  pathname,
  linkClassName,
  onNavigate,
  className = "mt-8",
}: {
  pathname: string;
  linkClassName: (href: string) => string;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <nav aria-label="Admin sections" className={`${className} grid gap-1`}>
      {navigationItems.map(({ href, label, icon: Icon }) => {
        const active = isActiveRoute(pathname, href);

        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={linkClassName(href)}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function isActiveRoute(pathname: string, href: string) {
  return href === "/admin"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}
