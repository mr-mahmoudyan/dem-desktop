import { NavLink } from "react-router";

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="flex w-full max-w-[435px] flex-col items-center gap-[14px] rounded-[14px] border border-[#E4E0D6] bg-[#FBFAF7] p-8 text-center dark:border-[#2E2C28] dark:bg-[#171717]">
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
            stroke="#C9C4B6"
            strokeWidth="2"
            className="dark:stroke-[#5E6168]"
          />
          <circle
            cx="32"
            cy="32"
            r="16"
            stroke="#C9C4B6"
            strokeWidth="2"
            strokeDasharray="2 5"
            className="dark:stroke-[#5E6168]"
          />
          <circle
            cx="32"
            cy="32"
            r="3"
            fill="#D08A2E"
            className="dark:fill-[#E0A04A]"
          />
        </svg>

        <h2 className="text-[18px] font-semibold leading-[25.2px] text-[#1B1D22] dark:text-[#FBFAF7]">
          {title}
        </h2>

        <p className="max-w-[300px] text-sm leading-[19.6px] text-[#5E6168] dark:text-[#9A9DA6]">
          This page is still in progress. Head over to your Pomodoro timer to
          stay focused in the meantime.
        </p>

        <NavLink
          to="/pomodoro"
          className="mt-[2px] flex h-11 items-center justify-center rounded-full bg-[#1B1D22] px-6 pb-0.5 text-[15px] font-semibold text-[#FBFAF7] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1D22] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBFAF7] dark:bg-[#FBFAF7] dark:text-[#1B1D22] dark:focus-visible:ring-[#FBFAF7] dark:focus-visible:ring-offset-[#171717]"
        >
          Go to Pomodoro
        </NavLink>
      </div>
    </div>
  );
}