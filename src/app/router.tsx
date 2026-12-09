import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "./AppLayout";
import { PlaceholderPage } from "./PlaceholderPage";
import { ROUTES } from "./routes";
import { InboxPage } from "@/features/inbox/InboxPage";
import { inboxAction, inboxLoader } from "@/features/inbox/inboxRoute";
import { NextActionsPage } from "@/features/next-actions/NextActionsPage";
import { nextActionsAction, nextActionsLoader } from "@/features/next-actions/nextActionsRoute";
import { trashLoader } from "@/features/trash/trashRoute";
import { maybeLoader } from "@/features/maybe-one-day/maybeRoute";
import { MaybePage } from "@/features/maybe-one-day/MaybePage";
import { waitingLoader } from "@/features/waiting/waitingRoute";
import { WaitingPage } from "@/features/waiting/WaitingPage";
import { ReferencePage } from "@/features/reference/ReferencePage";
import { referenceLoader } from "@/features/reference/referenceRoute";
import { QuickCapturePage } from "@/features/quick-capture/QuickCapturePage";

const rel = (path: string) => path.slice(1); // "/inbox" -> "inbox"

export const router = createBrowserRouter([
  { path: ROUTES.quickCapture, Component: QuickCapturePage },
  {
    path: ROUTES.home,
    Component: AppLayout,
    children: [
      { index: true, element: <Navigate to={ROUTES.pomodoro} replace /> },
      { path: rel(ROUTES.assistant), element: <PlaceholderPage title="Assistant" /> },
      { path: rel(ROUTES.inbox), loader: inboxLoader, action: inboxAction, Component: InboxPage },
      { path: rel(ROUTES.waiting), loader: waitingLoader, Component: WaitingPage },
      { path: rel(ROUTES.next), loader: nextActionsLoader, action: nextActionsAction, Component: NextActionsPage },
      { path: rel(ROUTES.projects), element: <PlaceholderPage title="Projects" /> },
      { path: rel(ROUTES.maybe), loader: maybeLoader, Component: MaybePage },
      { path: rel(ROUTES.reference), loader: referenceLoader, Component: ReferencePage },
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
      { path: rel(ROUTES.profile), element: <PlaceholderPage title="Profile" /> },
      {
        path: rel(ROUTES.settings),
        lazy: async () => {
          const { SettingsPage } = await import("@/features/settings/SettingsPage");
          return { Component: SettingsPage };
        },
      },
      {
        path: rel(ROUTES.trash),
        loader: trashLoader,
        lazy: async () => {
          const { TrashPage } = await import("@/features/trash/TrashPage");
          return { Component: TrashPage };
        },
      },
      { path: "*", element: <PlaceholderPage title="Page not found" /> },
    ],
  },
]);
