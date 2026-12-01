import { Badge } from "@/components/ui/badge";

export function ContentPending({
  title,
  children,
}: {
  title: string;
  children: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
      <Badge variant="outline" className="mb-4 border-primary/30 text-primary">
        Awaiting verification
      </Badge>
      <h3 className="text-xl font-semibold">{title}</h3>
      <p className="mt-2 max-w-prose text-muted-foreground">{children}</p>
    </div>
  );
}
