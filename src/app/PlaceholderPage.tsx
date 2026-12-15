import { NavLink } from "react-router";

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="flex w-full max-w-[435px] flex-col items-center gap-[14px] rounded-[14px] border border-border bg-card p-8 text-center">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="64"
          height="64"
          viewBox="0 0 64 64"
          fill="none"
        >
          <circle
            cx="32"
            cy="32"
            r="28"
            className="stroke-input"
            strokeWidth="2"
          />
          <circle
            cx="32"
            cy="32"
            r="16"
            className="stroke-input"
            strokeWidth="2"
            strokeDasharray="2 5"
          />
          <circle
            cx="32"
            cy="32"
            r="3"
            className="fill-mark"
          />
        </svg>

        <h2 className="text-[18px] font-semibold leading-[25.2px] text-foreground">
          {title}
        </h2>

        <p className="max-w-[300px] text-sm leading-[19.6px] text-muted-foreground">
          This page is still in progress. Head over to your Pomodoro timer to
          stay focused in the meantime.
        </p>

        <NavLink
          to="/pomodoro"
          className="mt-[2px] flex h-11 items-center justify-center rounded-full bg-primary px-6 pb-0.5 text-[15px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Go to Pomodoro
        </NavLink>
      </div>
    </div>
  );
}