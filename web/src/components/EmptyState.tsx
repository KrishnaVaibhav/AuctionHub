import type { ComponentType, ReactNode } from "react";
import type { IconProps } from "@phosphor-icons/react";

/**
 * The page or list has nothing to show yet. A dashed catalogue slot with a gold
 * icon, one short line saying what is missing and, when there is one, the
 * action that fills it. `compact` is for panels inside a page.
 */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  compact = false,
  className = "",
}: {
  icon: ComponentType<IconProps>;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={`empty-slot ${compact ? "px-5 py-8" : "px-6 py-14 sm:py-16"} ${className}`}>
      <span className={`empty-icon ${compact ? "h-11 w-11" : "h-14 w-14"}`} aria-hidden="true">
        <Icon size={compact ? 20 : 26} weight="duotone" />
      </span>
      <p className={`mt-4 font-display font-extrabold tracking-tight text-stone-900 ${compact ? "text-base" : "text-xl"}`}>{title}</p>
      {body && <p className="mx-auto mt-1.5 max-w-[42ch] text-sm leading-relaxed text-stone-500">{body}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
