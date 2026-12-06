import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import { router } from "@/app/router";
import { initTheme } from "@/app/theme";
import { MiniTimer } from "@/features/mini/MiniTimer";
import { repos } from "@/platform";
import "./App.css";

// The floating timer is the same app, opened in its own small window.
const isMini =
  new URLSearchParams(window.location.search).get("window") === "mini";

if (isMini) {
  document.documentElement.style.background = "transparent";
  document.body.style.background = "transparent";
} else {
  initTheme();

  // Dev-only: lets you try the database from the devtools console.
  if (import.meta.env.DEV) {
    (window as unknown as { dem: unknown }).dem = { repos };
  }
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isMini ? <MiniTimer /> : <RouterProvider router={router} />}
  </React.StrictMode>,
);
