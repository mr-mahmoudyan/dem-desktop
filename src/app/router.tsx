import { createBrowserRouter, Navigate } from "react-router";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { AppLayout } from "./AppLayout";
import { PlaceholderPage } from "./PlaceholderPage";
import { ROUTES } from "./routes";
import { PomodoroPage } from "@/features/pomodoro/PomodoroPage";

const rel = (path: string) => path.slice(1); // "/inbox" -> "inbox"

export const router = createBrowserRouter([
  {
    path: ROUTES.home,
    Component: AppLayout,
    children: [
      { index: true, element: <Navigate to={ROUTES.pomodoro} replace /> },
      { path: rel(ROUTES.assistant), element: <PlaceholderPage title="Assistant" /> },
      { path: rel(ROUTES.inbox), element: <PlaceholderPage title="Inbox" /> },
      { path: rel(ROUTES.waiting), element: <PlaceholderPage title="Waiting for" /> },
      { path: rel(ROUTES.next), element: <PlaceholderPage title="Next actions" /> },
      { path: rel(ROUTES.projects), element: <PlaceholderPage title="Projects" /> },
      { path: rel(ROUTES.maybe), element: <PlaceholderPage title="Maybe one day" /> },
      { path: rel(ROUTES.reference), element: <PlaceholderPage title="Reference" /> },
      { path: rel(ROUTES.calender), element: <PlaceholderPage title="Calender" /> },
      { path: rel(ROUTES.pomodoro), element: <PomodoroPage /> },
      { path: rel(ROUTES.habits), element: <PlaceholderPage title="Habits" /> },
      { path: rel(ROUTES.review), element: <PlaceholderPage title="Review" /> },
      { path: rel(ROUTES.reports), element: <PlaceholderPage title="Reports" /> },
      { path: rel(ROUTES.trash), element: <PlaceholderPage title="Trash" /> },
      { path: rel(ROUTES.profile), element: <PlaceholderPage title="Profile" /> },
      { path: rel(ROUTES.settings), element: <SettingsPage /> },
      { path: "*", element: <PlaceholderPage title="Page not found" /> },
    ],
  },
]);