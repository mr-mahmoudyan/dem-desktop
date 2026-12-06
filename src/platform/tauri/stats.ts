import { invoke } from "@tauri-apps/api/core";
import type { StatsRepository } from "@/core/repositories";
import type { FocusStats } from "@/core/types";

export const statsRepository: StatsRepository = {
  focus: (query) => invoke<FocusStats>("focus_stats", { query }),
};
