"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="site-container grid min-h-[60vh] place-items-center py-16">
      <section
        aria-labelledby="error-title"
        className="max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-sm"
      >
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Something went wrong
        </p>
        <h1 id="error-title" className="mt-3 text-3xl font-bold">
          This page could not be loaded
        </h1>
        <p className="mt-3 text-muted-foreground">
          Please try again. If the problem continues, come back later.
        </p>
        <Button className="mt-6 min-h-11 px-5" onClick={reset}>
          Try again
        </Button>
      </section>
    </main>
  );
}
