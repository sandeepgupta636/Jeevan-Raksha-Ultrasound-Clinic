"use client";

import { openBookingDialog } from "@/components/public/booking-form";
import type { ReactNode } from "react";

export function BookAppointmentButton({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <button type="button" onClick={openBookingDialog} className={className}>{children}</button>;
}
