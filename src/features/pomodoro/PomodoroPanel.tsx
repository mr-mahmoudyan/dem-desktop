import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { useTranslation } from "@/app/i18n";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatElapsed, formatHm, periodStarts } from "@/core/time";
import type { FocusStats, Project, Task } from "@/core/types";
import { cn } from "@/lib/utils";
import { repos } from "@/platform";
import { usePomodoro } from "./PomodoroProvider";

const LABEL = "text-xs uppercase tracking-[0.12em] text-muted-foreground";

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return fallback;
}

/** Right-hand side of the Pomodoro page: what to focus on, and how much time it took. */
export function PomodoroPanel() {
  const { t } = useTranslation();
  const p = usePomodoro();
  const { target, setTarget } = p;
  const locked = p.active !== null; // the target can't change mid-session

  const [projects, setProjects] = useState<Project[] | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<FocusStats | null>(null);
  const [addingProject, setAddingProject] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback((e: unknown) => setError(errorMessage(e, t("common.somethingWentWrong"))), [t]);

  // Projects
  useEffect(() => {
    let cancelled = false;
    repos.projects
      .list()
      .then((list) => {
        if (cancelled) return;
        setProjects(list);
        setAddingProject(list.length === 0);
      })
      .catch((e: unknown) => !cancelled && fail(e));
    return () => {
      cancelled = true;
    };
  }, [fail]);

  // Tasks of the chosen project
  const projectId = target.projectId;
  const reloadTasks = useCallback(async () => {
    if (!projectId) {
      setTasks([]);
      return;
    }
    const list = await repos.tasks.listForProject(projectId);
    setTasks(list);
    // Forget a task that is gone (finished or deleted elsewhere).
    if (target.taskId && !list.some((t) => t.id === target.taskId)) {
      setTarget({ ...target, taskId: null, taskTitle: null });
    }
  }, [projectId, target, setTarget]);

  useEffect(() => {
    reloadTasks().catch(fail);
    // Only when the project changes; reloadTasks changes with every selection.
  }, [projectId]);

  // Time totals: reload when the project changes or a session starts or ends.
  const activeId = p.active?.id ?? null;
  useEffect(() => {
    let cancelled = false;
    const since = periodStarts(new Date());
    repos.stats
      .focus({
        projectId,
        sinceToday: since.today,
        sinceWeek: since.week,
        sinceMonth: since.month,
      })
      .then((result) => !cancelled && setStats(result))
      .catch((e: unknown) => !cancelled && fail(e));
    return () => {
      cancelled = true;
    };
  }, [projectId, activeId, p.lastEndedId, fail]);

  // The running focus session counts live, until it is saved.
  const liveMs =
    p.active && p.active.kind === "focus"
      ? Math.max(p.plannedMs - p.remainingMs, 0)
      : 0;
  const liveTaskId = p.active?.taskId ?? null;
  const liveInProject = liveTaskId !== null && tasks.some((t) => t.id === liveTaskId);

  const chooseProject = (id: string | null) => {
    if (id === null) {
      setTarget({ projectId: null, projectTitle: null, taskId: null, taskTitle: null });
      return;
    }
    const project = projects?.find((pr) => pr.id === id);
    if (!project) return;
    setTarget({
      projectId: project.id,
      projectTitle: project.title,
      taskId: null,
      taskTitle: null,
    });
  };

  const createProject = async (title: string) => {
    try {
      const created = await repos.projects.create({ title });
      setProjects((list) => [created, ...(list ?? [])]);
      setAddingProject(false);
      setError(null);
      setTarget({
        projectId: created.id,
        projectTitle: created.title,
        taskId: null,
        taskTitle: null,
      });
    } catch (e) {
      fail(e);
    }
  };

  const createTask = async (title: string) => {
    if (!projectId) return;
    try {
      const created = await repos.tasks.create({ title, projectId });
      setTasks((list) => [...list, created]);
      setError(null);
      setTarget({ ...target, taskId: created.id, taskTitle: created.title });
    } catch (e) {
      fail(e);
    }
  };

  return (
    <aside
      aria-label={t("pomodoro.projectAndFocusTime")}
      className="hidden w-80 flex-none flex-col gap-8 border-s border-border bg-card px-6 py-8 lg:flex"
    >
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className={LABEL}>{t("pomodoro.project")}</span>
          <button
            type="button"
            onClick={() => setAddingProject(true)}
            disabled={locked || addingProject}
            className="min-h-11 rounded-md border border-border px-3 text-[13px] outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            + {t("pomodoro.newProject")}
          </button>
        </div>

        {addingProject && (
          <TextEntry
            label={t("pomodoro.newProjectName")}
            placeholder={t("pomodoro.projectName")}
            onSubmit={createProject}
            onCancel={projects && projects.length > 0 ? () => setAddingProject(false) : undefined}
          />
        )}

        {projects && projects.length > 0 && (
          <Select
            value={target.projectId}
            onValueChange={chooseProject}
            disabled={locked}
          >
            <SelectTrigger
              aria-label={t("pomodoro.project")}
              className="min-h-12 w-full rounded-md border-foreground bg-card px-3.5 text-[15px] font-semibold"
            >
              <SelectValue placeholder={t("pomodoro.chooseProject")}>
                {(selectedValue) =>
                  projects.find((project) => project.id === String(selectedValue))?.title ?? t("pomodoro.chooseProject")
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={null}>{t("pomodoro.noProject")}</SelectItem>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {projects && projects.length === 0 && !addingProject && (
          <p className="text-sm text-muted-foreground">
            {t("pomodoro.createProjectPrompt")}
          </p>
        )}

        {projectId && (
          <>
            <span id="sub-label" className={cn(LABEL, "mt-2")}>
              {t("pomodoro.focusOn")}
            </span>
            <div role="radiogroup" aria-labelledby="sub-label" className="flex flex-col gap-0.5">
              {tasks.map((task) => {
                const checked = target.taskId === task.id;
                const ms =
                  (stats?.taskMs[task.id] ?? 0) + (task.id === liveTaskId ? liveMs : 0);
                return (
                  <label
                    key={task.id}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-md px-3",
                      locked ? "cursor-default" : "cursor-pointer",
                      checked && "bg-secondary font-semibold",
                    )}
                  >
                    <input
                      type="radio"
                      name="subtask"
                      className="m-0 accent-primary"
                      checked={checked}
                      disabled={locked}
                      onChange={() =>
                        setTarget({ ...target, taskId: task.id, taskTitle: task.title })
                      }
                    />
                    <span className="flex-1 truncate">{task.title}</span>
                    <span className="text-xs font-normal text-muted-foreground tabular-nums">
                      {formatHm(ms)}
                    </span>
                  </label>
                );
              })}
            </div>
            {tasks.length === 0 && (
              <p className="text-sm text-muted-foreground">{t("pomodoro.noTasksPrompt")}</p>
            )}
            <TextEntry
              label={t("pomodoro.addSubtask")}
              placeholder={t("pomodoro.addSubtask")}
              dashed
              onSubmit={createTask}
            />
          </>
        )}

        {error && (
          <p role="alert" className="text-sm text-muted-foreground">
            {error}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <span className={LABEL}>{t("pomodoro.timeOnProject")}</span>
        <div className="flex flex-col gap-0.5">
          <span className="font-display text-[44px] font-light leading-[1.1] tabular-nums">
            {formatHm((stats?.projectMs ?? 0) + (liveInProject ? liveMs : 0))}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {target.projectTitle ? t("pomodoro.allSessionsOnProject", { project: target.projectTitle }) : t("pomodoro.chooseProject")}
          </span>
        </div>
        <div className="flex justify-between border-t border-border pt-3 text-[13px]">
          <span className="text-muted-foreground">{t("pomodoro.thisSession")}</span>
          <span className="font-semibold tabular-nums">{formatElapsed(liveMs)}</span>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <span className={LABEL}>{t("pomodoro.totalFocusTime")}</span>
        <div className="flex justify-between gap-2">
          {(
            [
              [t("pomodoro.today"), stats?.todayMs],
              [t("pomodoro.thisWeek"), stats?.weekMs],
              [t("pomodoro.thisMonth"), stats?.monthMs],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">{label}</span>
              <span className="text-lg font-semibold tabular-nums">
                {formatHm((value ?? 0) + liveMs)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}

/** A single-line input: Enter saves, Escape cancels. */
function TextEntry({
  label,
  placeholder,
  dashed = false,
  onSubmit,
  onCancel,
}: {
  label: string;
  placeholder: string;
  dashed?: boolean;
  onSubmit: (value: string) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [value, setValue] = useState("");

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      const title = value.trim();
      if (title) {
        void onSubmit(title);
        setValue("");
      }
    } else if (event.key === "Escape") {
      setValue("");
      onCancel?.();
    }
  };

  return (
    <input
      type="text"
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={onKeyDown}
      className={cn(
        "min-h-11 rounded-md border bg-transparent px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        dashed ? "border-dashed border-input" : "border-border",
      )}
    />
  );
}
