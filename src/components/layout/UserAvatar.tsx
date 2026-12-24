import { cn, initialFromEmail } from "@/lib/format";

type UserAvatarProps = {
  email?: string | null;
  className?: string;
};

/** Avatar tipográfico con la inicial del correo. No depende de imágenes externas. */
export function UserAvatar({ email, className }: UserAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-9 shrink-0 select-none items-center justify-center rounded-full",
        "border border-mint/20 bg-[radial-gradient(circle_at_28%_22%,#224434_0%,#102017_62%,#0a130e_100%)]",
        "text-[12px] font-extrabold tracking-[-0.02em] text-mint shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
        className,
      )}
    >
      {initialFromEmail(email)}
    </span>
  );
}
