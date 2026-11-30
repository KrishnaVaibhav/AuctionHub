import type { ReactNode } from "react";

/**
 * Page masthead: a full-bleed ink band that starts under the floating nav,
 * like the cover of a sale catalogue. Every page opens with one, so the site
 * reads as one sale room. Dark in both themes; a gold rule closes it.
 *
 * Must be the first child of the page so its negative top margin tucks it
 * under the header.
 */
export function Masthead({
  eyebrow,
  title,
  sub,
  lead,
  actions,
  children,
  compact,
  center,
  className = "",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  /** Shown before the title block, such as an avatar. */
  lead?: ReactNode;
  actions?: ReactNode;
  /** Extra content under the title, inside the band. */
  children?: ReactNode;
  /** Smaller title and padding, for pages where the content below should lead. */
  compact?: boolean;
  center?: boolean;
  className?: string;
}) {
  return (
    <section className={`masthead ${className}`}>
      <div className="mx-auto max-w-page px-4 sm:px-6 2xl:px-8">
        <div
          className={`flex flex-wrap gap-x-8 gap-y-6 ${center ? "flex-col items-center text-center" : "items-end justify-between"} ${
            compact ? "py-7 sm:py-9" : "py-10 sm:py-16"
          }`}
        >
          <div className={`flex min-w-0 flex-1 gap-5 ${center ? "flex-col items-center" : "items-end"}`}>
            {lead && <div className="enter shrink-0">{lead}</div>}
            <div className="min-w-0 flex-1">
              {eyebrow && <div className={`masthead-eyebrow enter ${center ? "justify-center" : ""}`}>{eyebrow}</div>}
              <h1 className={`masthead-title enter ${compact ? "masthead-title-sm" : ""}`} style={{ ["--i" as string]: 1 }}>
                {title}
              </h1>
              {sub && (
                <div className={`enter mt-4 max-w-2xl text-sm leading-relaxed text-stone-500 sm:text-base ${center ? "mx-auto" : ""}`} style={{ ["--i" as string]: 2 }}>
                  {sub}
                </div>
              )}
              {children && (
                <div className="enter mt-6" style={{ ["--i" as string]: 3 }}>
                  {children}
                </div>
              )}
            </div>
          </div>
          {actions && (
            <div className="enter flex flex-wrap items-center gap-2" style={{ ["--i" as string]: 2 }}>
              {actions}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
