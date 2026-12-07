import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "./AppLayout";
import { PlaceholderPage } from "./PlaceholderPage";
import { ROUTES } from "./routes";
import { InboxPage } from "@/features/inbox/InboxPage";
import { inboxAction, inboxLoader } from "@/features/inbox/inboxRoute";
import { NextActionsPage } from "@/features/next-actions/NextActionsPage";
import { nextActionsAction, nextActionsLoader } from "@/features/next-actions/nextActionsRoute";

const rel = (path: string) => path.slice(1); // "/inbox" -> "inbox"

export const router = createBrowserRouter([
  {
    path: ROUTES.home,
    Component: AppLayout,
    children: [
      { index: true, element: <Navigate to={ROUTES.pomodoro} replace /> },
      { path: rel(ROUTES.assistant), element: <PlaceholderPage title="Assistant" /> },
      { path: rel(ROUTES.inbox), loader: inboxLoader, action: inboxAction, Component: InboxPage },
      { path: rel(ROUTES.waiting), element: <PlaceholderPage title="Waiting for" /> },
      { path: rel(ROUTES.next), loader: nextActionsLoader, action: nextActionsAction, Component: NextActionsPage },
      { path: rel(ROUTES.projects), element: <PlaceholderPage title="Projects" /> },
      { path: rel(ROUTES.maybe), element: <PlaceholderPage title="Maybe one day" /> },
      { path: rel(ROUTES.reference), element: <PlaceholderPage title="Reference" /> },
      { path: rel(ROUTES.calender), element: <PlaceholderPage title="Calender" /> },
      {
        path: rel(ROUTES.pomodoro),
        lazy: async () => {
          const { PomodoroPage } = await import("@/features/pomodoro/PomodoroPage");
          return { Component: PomodoroPage };
        },
      },
      { path: rel(ROUTES.habits), element: <PlaceholderPage title="Habits" /> },
      { path: rel(ROUTES.review), element: <PlaceholderPage title="Review" /> },
      { path: rel(ROUTES.reports), element: <PlaceholderPage title="Reports" /> },
      { path: rel(ROUTES.trash), element: <PlaceholderPage title="Trash" /> },
      { path: rel(ROUTES.profile), element: <PlaceholderPage title="Profile" /> },
      {
        path: rel(ROUTES.settings),
        lazy: async () => {
          const { SettingsPage } = await import("@/features/settings/SettingsPage");
          return { Component: SettingsPage };
        },
      },
      { path: "*", element: <PlaceholderPage title="Page not found" /> },
    ],
  },
]);
