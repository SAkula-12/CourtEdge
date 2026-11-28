import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface UnavailableViewProps {
  title: string;
  description: string;
  actionHref: "/gametime" | "/profile";
  actionLabel: string;
}

export function UnavailableView({ title, description, actionHref, actionLabel }: UnavailableViewProps) {
  return (
    <div className="ce-page">
      <h1 className="ce-title mb-6">{title}</h1>
      <section aria-label="Availability" className="max-w-xl border-t border-[var(--ce-border)] pt-5">
        <p className="ce-muted max-w-prose text-sm leading-relaxed">{description}</p>
        <Link href={actionHref} className="ce-secondary mt-5 inline-flex min-h-11 items-center gap-2 px-4 text-sm">
          {actionLabel}
          <ArrowRight aria-hidden="true" size={16} />
        </Link>
      </section>
    </div>
  );
}
