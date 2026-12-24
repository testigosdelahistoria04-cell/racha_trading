import Link from "next/link";
import { cn } from "@/lib/format";

type BrandMarkProps = {
  className?: string;
  /** Si se pasa, el SVG se anuncia como imagen con este título. */
  title?: string;
};

/**
 * Marca de Racha: tres barras ascendentes y un punto dorado.
 * Es la misma geometría que usan los iconos de la PWA.
 */
export function BrandMark({ className, title }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <rect x="1" y="1" width="46" height="46" rx="13.5" fill="#0B1510" stroke="#20362A" strokeWidth="1.2" />
      <rect x="11" y="27" width="7.25" height="11" rx="3" fill="#4AC184" />
      <rect x="20.5" y="20" width="7.25" height="18" rx="3" fill="#7CE7AB" />
      <rect x="30" y="11.5" width="7.25" height="26.5" rx="3" fill="#A9F6C9" />
      <circle cx="33.6" cy="8" r="1.8" fill="#F1CE87" />
    </svg>
  );
}

type BrandLockupProps = {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  href?: string;
  className?: string;
  label?: string;
};

const markSizes = {
  sm: "size-8",
  md: "size-9",
  lg: "size-11",
} as const;

const textSizes = {
  sm: "text-[1.18rem]",
  md: "text-[1.32rem]",
  lg: "text-[1.52rem]",
} as const;

export function BrandLockup({
  size = "md",
  showTagline = true,
  href,
  className,
  label = "Racha",
}: BrandLockupProps) {
  const content = (
    <>
      <BrandMark className={markSizes[size]} />
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            "font-extrabold leading-none tracking-[-0.055em] text-ink",
            textSizes[size],
          )}
        >
          racha<span className="text-mint">.</span>
        </span>
        {showTagline ? (
          <span className="mt-[5px] font-mono text-[8px] font-medium uppercase leading-none tracking-[0.21em] text-dim">
            Diario de trading
          </span>
        ) : null}
      </span>
    </>
  );

  const base = cn("inline-flex items-center gap-2.5 rounded-xl", className);

  if (href) {
    return (
      <Link href={href} prefetch={true} aria-label={`${label} — ir al inicio`} className={base}>
        {content}
      </Link>
    );
  }

  return (
    <span aria-label={label} className={base}>
      {content}
    </span>
  );
}
