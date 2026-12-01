import Link from "next/link";
import { siteConfig } from "@/lib/config/site";
import { BookAppointmentButton } from "@/components/public/book-appointment-button";

const links = [
  { href: "/about", label: "About" },
  { href: "/doctor", label: "Doctor" },
  { href: "/services", label: "Services" },
  { href: "/contact", label: "Contact" },
];

export function PublicFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#07222b] py-8 text-[#c3dce0]">
      <div className="site-container grid gap-8 sm:grid-cols-[1fr_auto]">
        <div>
          <p className="display-font font-semibold text-white">
            {siteConfig.name}
          </p>
          <p className="devanagari-font mt-1 text-sm text-[#9fc3c9]">
            {siteConfig.devanagariName}
          </p>
          <p className="mt-4 max-w-md text-sm">
            Clinic profile details are withheld until verified by an
            authorized representative.
          </p>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-3">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm underline-offset-4 hover:text-white hover:underline"
            >
              {link.label}
            </Link>
          ))}
          <BookAppointmentButton className="text-sm underline-offset-4 hover:text-white hover:underline">Appointments</BookAppointmentButton>
        </nav>
      </div>
      <div className="site-container mt-8 border-t border-white/10 pt-5 text-xs text-[#9fc3c9]">
      Appointment requests remain pending until the doctor reviews them.
      </div>
    </footer>
  );
}
