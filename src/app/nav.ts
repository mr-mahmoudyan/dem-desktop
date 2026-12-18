import type { IconName } from "@/components/icons";
import { ROUTES } from "./routes";

export type NavItem = {
  id: string;
  labelKey:
    | "navigation.assistant"
    | "navigation.inbox"
    | "navigation.waiting"
    | "navigation.nextActions"
    | "navigation.projects"
    | "navigation.maybeOneDay"
    | "navigation.reference"
    | "navigation.pomodoro"
    | "navigation.habits"
    | "navigation.trash"
    | "navigation.settings"
    | "app.calendar"
    | "app.review"
    | "app.reports"
    | "app.profile";
  to: string;
  icon: IconName;
  enabled: boolean; // flip to true when the page exists
};

export const MAIN_NAV: NavItem[] = [
  { id: "assistant", labelKey: "navigation.assistant", to: ROUTES.assistant, icon: "assistant", enabled: false },
  { id: "inbox", labelKey: "navigation.inbox", to: ROUTES.inbox, icon: "inbox", enabled: true },
  { id: "waiting", labelKey: "navigation.waiting", to: ROUTES.waiting, icon: "waiting", enabled: true },
  { id: "next", labelKey: "navigation.nextActions", to: ROUTES.next, icon: "next", enabled: true },
  { id: "projects", labelKey: "navigation.projects", to: ROUTES.projects, icon: "projects", enabled: true },
  { id: "maybe", labelKey: "navigation.maybeOneDay", to: ROUTES.maybe, icon: "maybe", enabled: true },
  { id: "reference", labelKey: "navigation.reference", to: ROUTES.reference, icon: "reference", enabled: true },
  { id: "calender", labelKey: "app.calendar", to: ROUTES.calender, icon: "calender", enabled: false },
  { id: "pomodoro", labelKey: "navigation.pomodoro", to: ROUTES.pomodoro, icon: "pomodoro", enabled: true },
  { id: "habits", labelKey: "navigation.habits", to: ROUTES.habits, icon: "habits", enabled: true },
  { id: "review", labelKey: "app.review", to: ROUTES.review, icon: "review", enabled: false },
  { id: "reports", labelKey: "app.reports", to: ROUTES.reports, icon: "reports", enabled: false },
];

export const FOOT_NAV: NavItem[] = [
  { id: "profile", labelKey: "app.profile", to: ROUTES.profile, icon: "profile", enabled: false },
  { id: "trash", labelKey: "navigation.trash", to: ROUTES.trash, icon: "trash", enabled: true },
  { id: "settings", labelKey: "navigation.settings", to: ROUTES.settings, icon: "settings", enabled: true },
];