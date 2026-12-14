import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import { router } from "@/app/router";
import { loadSettings } from "@/app/settingsStore";
import { initTheme } from "@/app/theme";
import { MiniTimer } from "@/features/mini/MiniTimer";
import { FloatingNextActions } from "@/features/next-actions/FloatingNextActions";
import { repos } from "@/platform";
import "./App.css";

// Floating windows reuse the app and render only their own compact UI.
const floatingWindow = new URLSearchParams(window.location.search).get("window");
const isFloatingTimer = floatingWindow === "mini";
const isFloatingNextActions = floatingWindow === "next-actions";

async function start() {
  if (isFloatingTimer || isFloatingNextActions) {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }

  if (!isFloatingTimer) {
    // Settings first, so the theme and the timer lengths are right on the first screen.
    await loadSettings();
    initTheme();

    // Dev-only: lets you try the database from the devtools console.
    if (import.meta.env.DEV) {
      (window as unknown as { dem: unknown }).dem = { repos };
    }
  }

  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      {isFloatingTimer ? (
        <MiniTimer />
      ) : isFloatingNextActions ? (
        <FloatingNextActions />
      ) : (
        <RouterProvider router={router} />
      )}
    </React.StrictMode>,
  );
}

void start();
