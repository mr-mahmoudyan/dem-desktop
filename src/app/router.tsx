import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "./AppLayout";
import { PlaceholderPage } from "./PlaceholderPage";
import { RootLayout } from "./RootLayout";
import { ROUTES } from "./routes";
import { MiniPopover } from "@/features/mini/MiniPopover";
import { inboxAction, inboxLoader } from "@/features/inbox/inboxRoute";
import { nextActionsAction, nextActionsLoader } from "@/features/next-actions/nextActionsRoute";
import { trashLoader } from "@/features/trash/trashRoute";
import { maybeLoader } from "@/features/maybe-one-day/maybeRoute";
import { waitingLoader } from "@/features/waiting/waitingRoute";
import { referenceLoader } from "@/features/reference/referenceRoute";
import { projectsLoader } from "@/features/projects/projectsRoute";
import { habitsLoader } from "@/features/habits/habitsRoute";

const childPath = (path: string) => path.slice(1);
type PlaceholderTitleKey = "app.assistant" | "app.calendar" | "app.review" | "app.reports" | "app.profile";

const placeholderRoute = (path: string, titleKey: PlaceholderTitleKey) => ({
  path: childPath(path),
  element: <PlaceholderPage titleKey={titleKey} />,
});

export const router = createBrowserRouter([
  {
    path: ROUTES.quickCapture,
    lazy: () => import("@/features/quick-capture/QuickCapturePage").then(({ QuickCapturePage }) => ({ Component: QuickCapturePage })),
  },
  {
    path: ROUTES.miniTimer,
    Component: MiniPopover,
  },
  {
    Component: RootLayout,
    children: [
      {
        path: ROUTES.deepFocus,
        lazy: async () => {
          const { DeepFocusPage } = await import("@/features/pomodoro/DeepFocusPage");
          return { Component: DeepFocusPage };
        },
      },
      {
        path: ROUTES.break,
        lazy: async () => {
          const { BreakPage } = await import("@/features/pomodoro/BreakPage");
          return { Component: BreakPage };
        },
      },
      {
        path: ROUTES.home,
        Component: AppLayout,
        children: [
          { index: true, element: <Navigate to={ROUTES.pomodoro} replace /> },
          placeholderRoute(ROUTES.assistant, "app.assistant"),
          {
            path: childPath(ROUTES.inbox),
            loader: inboxLoader,
            action: inboxAction,
            lazy: () => import("@/features/inbox/InboxPage").then(({ InboxPage }) => ({ Component: InboxPage })),
          },
          {
            path: childPath(ROUTES.waiting),
            loader: waitingLoader,
            lazy: () => import("@/features/waiting/WaitingPage").then(({ WaitingPage }) => ({ Component: WaitingPage })),
          },
          {
            path: childPath(ROUTES.next),
            loader: nextActionsLoader,
            action: nextActionsAction,
            lazy: () => import("@/features/next-actions/NextActionsPage").then(({ NextActionsPage }) => ({ Component: NextActionsPage })),
          },
          {
            path: `${childPath(ROUTES.projects)}/:projectId?`,
            loader: projectsLoader,
            lazy: () => import("@/features/projects/ProjectsPage").then(({ ProjectsPage }) => ({ Component: ProjectsPage })),
          },
          {
            path: childPath(ROUTES.maybe),
            loader: maybeLoader,
            lazy: () => import("@/features/maybe-one-day/MaybePage").then(({ MaybePage }) => ({ Component: MaybePage })),
          },
          {
            path: childPath(ROUTES.reference),
            loader: referenceLoader,
            lazy: () => import("@/features/reference/ReferencePage").then(({ ReferencePage }) => ({ Component: ReferencePage })),
          },
          placeholderRoute(ROUTES.calender, "app.calendar"),
          {
            path: childPath(ROUTES.pomodoro),
            lazy: () => import("@/features/pomodoro/PomodoroPage").then(({ PomodoroPage }) => ({ Component: PomodoroPage })),
          },
          {
            path: `${childPath(ROUTES.habits)}/:habitId?`,
            loader: habitsLoader,
            lazy: () => import("@/features/habits/HabitsPage").then(({ HabitsPage }) => ({ Component: HabitsPage })),
          },
          placeholderRoute(ROUTES.review, "app.review"),
          placeholderRoute(ROUTES.reports, "app.reports"),
          placeholderRoute(ROUTES.profile, "app.profile"),
          {
            path: childPath(ROUTES.settings),
            lazy: () => import("@/features/settings/SettingsPage").then(({ SettingsPage }) => ({ Component: SettingsPage })),
          },
          {
            path: childPath(ROUTES.trash),
            loader: trashLoader,
            lazy: () => import("@/features/trash/TrashPage").then(({ TrashPage }) => ({ Component: TrashPage })),
          },
          { path: "*", element: <PlaceholderPage titleKey="app.notFound" /> },
        ],
      },
    ],
  },
]);
