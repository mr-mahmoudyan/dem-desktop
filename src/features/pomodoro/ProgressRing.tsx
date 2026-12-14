import { cn } from "@/lib/utils";

/**
 * The timer ring. The track and the progress share a radius; `outline` adds the thin outer
 * circle and `dotted` the dotted one that the larger screens have.
 */
export function ProgressRing(props: {
  size: number;
  radius: number;
  stroke: number;
  /** Elapsed share of the session, 0 to 1. */
  fraction: number;
  outline?: number;
  dotted?: number;
  /** When set the ring is a labelled image, otherwise it is decoration. */
  label?: string;
  trackClass?: string;
  markClass?: string;
  lineClass?: string;
}) {
  const { size, radius, stroke, fraction } = props;
  const c = size / 2;
  const length = 2 * Math.PI * radius;
  const track = props.trackClass ?? "stroke-border";
  const line = props.lineClass ?? "stroke-border";
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      {...(props.label ? { role: "img", "aria-label": props.label } : { "aria-hidden": true })}
      className="absolute inset-0"
    >
      {props.outline !== undefined && (
        <circle cx={c} cy={c} r={props.outline} fill="none" strokeWidth={1} className={line} />
      )}
      {props.dotted !== undefined && (
        <circle cx={c} cy={c} r={props.dotted} fill="none" strokeWidth={1} strokeDasharray="2 6" className={line} />
      )}
      <circle cx={c} cy={c} r={radius} fill="none" strokeWidth={stroke} className={track} />
      {fraction > 0 && (
        <circle
          cx={c}
          cy={c}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - fraction)}
          transform={`rotate(-90 ${c} ${c})`}
          className={cn(
            props.markClass ?? "stroke-mark",
            "transition-[stroke-dashoffset] duration-300 ease-linear motion-reduce:transition-none",
          )}
        />
      )}
    </svg>
  );
}