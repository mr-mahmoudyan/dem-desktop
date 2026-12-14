import type { SVGProps } from "react";

const PATHS = {
  assistant: <path d="M5 6h14v10h-8l-4 3v-3H5z" />,
  inbox: (
    <>
      <path d="M3 13l2.5-7h13L21 13v6H3z" />
      <path d="M3 13h5l1 2h6l1-2h5" />
    </>
  ),
  waiting: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 19c1-4 11-4 12 0" />
      <circle cx="18" cy="16" r="3" />
      <path d="M18 14.5V16l1 .8" />
    </>
  ),
  next: <path d="M5 12h14M13 6l6 6-6 6" />,
  projects: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M4 10h16" />
    </>
  ),
  maybe: <path d="M7 18a4 4 0 1 1 1-7.9A5 5 0 0 1 18 11a3.5 3.5 0 0 1-.5 7z" />,
  reference: (
    <>
      <path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
      <path d="M5 17a3 3 0 0 1 3-3h10" />
    </>
  ),
  calender: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8 3v4M16 3v4" />
    </>
  ),
  pomodoro: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  habits: <path d="M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5" />,
  review: (
    <>
      <path d="M5 5h14M5 12h14M5 19h9" />
    </>
  ),
  reports: (
    <>
      <path d="M5 20V11M12 20V4M19 20v-7" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-4 14.5-4 16 0" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
  reset: <path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" />,
  skip: <path d="M6 6l9 6-9 6zM19 6v12" />,
  play: <path d="M7 4v16l13-8z" />,
  pause: (
    <>
      <path d="M6 5h4v14H6z" />
      <path d="M14 5h4v14h-4z" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

type IconProps = { name: IconName; size?: number } & Omit<
  SVGProps<SVGSVGElement>,
  "name"
>;

export function Icon({ name, size = 18, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {PATHS[name]}
    </svg>
  );
}