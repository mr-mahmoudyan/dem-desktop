import { sessionRepository } from "@/platform/tauri/sessions";
import { taskRepository } from "@/platform/tauri/tasks";

export const repos = {
  tasks: taskRepository,
  sessions: sessionRepository,
};

export { playChime, unlockAudio } from "./audio";
export { notify } from "./tauri/notify";