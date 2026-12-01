import { Menu } from "lucide-react";
import Link from "next/link";
import { siteConfig } from "@/lib/config/site";
import { BookAppointmentButton } from "@/components/public/book-appointment-button";

const navigation = [
  { href: "/about", label: "About" },
  { href: "/doctor", label: "Doctor" },
  { href: "/services", label: "Services" },
  { href: "/contact", label: "Contact" },
];

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07222b] text-white shadow-sm">
      <div className="site-container flex min-h-16 items-center justify-between gap-6 py-2">
        <Link
          href="/"
          aria-label={`${siteConfig.name} home`}
          className="flex min-w-0 flex-col leading-tight"
        >
          <span className="display-font truncate text-base font-bold sm:text-lg">
            {siteConfig.name}
          </span>
          <span className="devanagari-font mt-1 text-xs text-[#9fc3c9]">
            {siteConfig.devanagariName}
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-6 lg:flex"
        >
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm text-[#c3dce0] transition-colors hover:text-white"
            >
              {item.label}
            </Link>
          ))}
          <BookAppointmentButton className="rounded-full bg-[#f2b84b] px-5 py-2 text-sm font-medium text-[#1a1200] hover:bg-[#ffca68]">Appointments</BookAppointmentButton>
        </nav>

        <details className="relative lg:hidden">
          <summary className="grid size-11 cursor-pointer list-none place-items-center rounded-full border border-white/20 text-white hover:bg-white/10 [&::-webkit-details-marker]:hidden">
            <Menu aria-hidden="true" className="size-5" />
            <span className="sr-only">Open navigation menu</span>
          </summary>
          <nav
            aria-label="Mobile navigation"
            className="absolute right-0 top-14 grid min-w-52 gap-1 rounded-xl border border-white/10 bg-[#07222b] p-2 shadow-xl"
          >
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-lg px-4 py-3 text-sm text-[#c3dce0] hover:bg-white/10 hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            <BookAppointmentButton className="rounded-lg px-4 py-3 text-left text-sm font-semibold text-[#f2b84b] hover:bg-white/10">Appointments</BookAppointmentButton>
          </nav>
        </details>
      </div>
    </header>
  );
}
