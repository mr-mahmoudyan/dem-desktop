import type { IconName } from "@/components/icons";
import { ROUTES } from "./routes";

export type NavItem = {
  id: string;
  label: string;
  to: string;
  icon: IconName;
  enabled: boolean; // flip to true when the page exists
};

export const MAIN_NAV: NavItem[] = [
  { id: "assistant", label: "Assistant", to: ROUTES.assistant, icon: "assistant", enabled: true },
  { id: "inbox", label: "Inbox", to: ROUTES.inbox, icon: "inbox", enabled: true },
  { id: "waiting", label: "Waiting for", to: ROUTES.waiting, icon: "waiting", enabled: true },
  { id: "next", label: "Next actions", to: ROUTES.next, icon: "next", enabled: true },
  { id: "projects", label: "Projects", to: ROUTES.projects, icon: "projects", enabled: true },
  { id: "maybe", label: "Maybe one day", to: ROUTES.maybe, icon: "maybe", enabled: true },
  { id: "reference", label: "Reference", to: ROUTES.reference, icon: "reference", enabled: true },
  { id: "calender", label: "Calender", to: ROUTES.calender, icon: "calender", enabled: true },
  { id: "pomodoro", label: "Pomodoro", to: ROUTES.pomodoro, icon: "pomodoro", enabled: true },
  { id: "habits", label: "Habits", to: ROUTES.habits, icon: "habits", enabled: true },
  { id: "review", label: "Review", to: ROUTES.review, icon: "review", enabled: true },
  { id: "reports", label: "Reports", to: ROUTES.reports, icon: "reports", enabled: true },
];

export const FOOT_NAV: NavItem[] = [
  { id: "profile", label: "Profile", to: ROUTES.profile, icon: "profile", enabled: true },
  { id: "trash", label: "Trash", to: ROUTES.trash, icon: "trash", enabled: true },
  { id: "settings", label: "Settings", to: ROUTES.settings, icon: "settings", enabled: true },
];