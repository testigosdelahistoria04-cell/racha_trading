import type { ReactNode } from "react";
import { cn } from "@/lib/format";

type PageHeaderProps = {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function PageHeader({ eyebrow, title, description, action, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "rise flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-8",
        className,
      )}
    >
      <div className="min-w-0 max-w-2xl">
        <p className="eyebrow flex items-center gap-2.5 text-mint/80">
          <span className="h-px w-5 bg-mint/45" aria-hidden="true" />
          {eyebrow}
        </p>
        <h1 className="mt-3 text-[clamp(2rem,6vw,3.1rem)] font-semibold leading-[1.03] tracking-[-0.055em] text-ink">
          {title}
        </h1>
        {description ? (
          <p className="mt-3.5 max-w-xl text-[0.93rem] leading-relaxed text-mist sm:text-[0.97rem]">
            {description}
          </p>
        ) : null}
      </div>

      {action ? <div className="w-full shrink-0 sm:w-auto">{action}</div> : null}
    </header>
  );
}
