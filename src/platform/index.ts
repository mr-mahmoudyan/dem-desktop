import { projectRepository } from "@/platform/tauri/projects";
import { sessionRepository } from "@/platform/tauri/sessions";
import { statsRepository } from "@/platform/tauri/stats";
import { taskRepository } from "@/platform/tauri/tasks";

export const repos = {
  tasks: taskRepository,
  projects: projectRepository,
  sessions: sessionRepository,
  stats: statsRepository,
};

export { playChime, unlockAudio } from "@/platform/audio";
export { notify } from "@/platform/tauri/notify";
export { timerBridge } from "@/platform/tauri/timer";
