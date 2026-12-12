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
import { ProjectsPage } from "@/features/projects/ProjectsPage";
import { projectsLoader } from "@/features/projects/projectsRoute";
import { HabitsPage } from "@/features/habits/HabitsPage";
import { habitsLoader } from "@/features/habits/habitsRoute";

const childPath = (path: string) => path.slice(1);
const placeholderRoute = (path: string, title: string) => ({
  path: childPath(path),
  element: <PlaceholderPage title={title} />,
});

export const router = createBrowserRouter([
  { path: ROUTES.quickCapture, Component: QuickCapturePage },
  {
    path: ROUTES.home,
    Component: AppLayout,
    children: [
      { index: true, element: <Navigate to={ROUTES.pomodoro} replace /> },
      placeholderRoute(ROUTES.assistant, "Assistant"),
      { path: childPath(ROUTES.inbox), loader: inboxLoader, action: inboxAction, Component: InboxPage },
      { path: childPath(ROUTES.waiting), loader: waitingLoader, Component: WaitingPage },
      { path: childPath(ROUTES.next), loader: nextActionsLoader, action: nextActionsAction, Component: NextActionsPage },
      { path: `${childPath(ROUTES.projects)}/:projectId?`, loader: projectsLoader, Component: ProjectsPage },
      { path: childPath(ROUTES.maybe), loader: maybeLoader, Component: MaybePage },
      { path: childPath(ROUTES.reference), loader: referenceLoader, Component: ReferencePage },
      placeholderRoute(ROUTES.calender, "Calender"),
      {
        path: childPath(ROUTES.pomodoro),
        lazy: () => import("@/features/pomodoro/PomodoroPage").then(({ PomodoroPage }) => ({ Component: PomodoroPage })),
      },
      { path: `${childPath(ROUTES.habits)}/:habitId?`, loader: habitsLoader, Component: HabitsPage },
      placeholderRoute(ROUTES.review, "Review"),
      placeholderRoute(ROUTES.reports, "Reports"),
      placeholderRoute(ROUTES.profile, "Profile"),
      {
        path: childPath(ROUTES.settings),
        lazy: () => import("@/features/settings/SettingsPage").then(({ SettingsPage }) => ({ Component: SettingsPage })),
      },
      {
        path: childPath(ROUTES.trash),
        loader: trashLoader,
        lazy: () => import("@/features/trash/TrashPage").then(({ TrashPage }) => ({ Component: TrashPage })),
      },
      { path: "*", element: <PlaceholderPage title="Page not found" /> },
    ],
  },
]);
