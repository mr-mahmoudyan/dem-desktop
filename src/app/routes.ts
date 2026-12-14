export const ROUTES = {
  home: "/",
  quickCapture: "/quick-capture",
  assistant: "/assistant",
  inbox: "/inbox",
  waiting: "/waiting",
  next: "/next",
  projects: "/projects",
  maybe: "/maybe",
  reference: "/reference",
  calender: "/calender",
  pomodoro: "/pomodoro",
  deepFocus: "/deep-focus",
  break: "/break",
  miniTimer: "/mini-timer",
  habits: "/habits",
  review: "/review",
  reports: "/reports",
  trash: "/trash",
  profile: "/profile",
  settings: "/settings",
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];