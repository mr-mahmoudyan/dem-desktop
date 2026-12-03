import { invoke } from "@tauri-apps/api/core";
import type { SessionRepository } from "@/core/repositories";
import type { PomodoroState, Session } from "@/core/types";

export const sessionRepository: SessionRepository = {
  state: () => invoke<PomodoroState>("pomodoro_state"),
  start: (input) => invoke<Session>("session_start", { input }),
  pause: (id) => invoke<Session>("session_pause", { id }),
  resume: (id) => invoke<Session>("session_resume", { id }),
  finish: (id, outcome) => invoke<Session>("session_finish", { id, outcome }),
};