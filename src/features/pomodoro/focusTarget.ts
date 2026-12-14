/** What the user is working on: a project and one of its tasks. */
export interface FocusTarget {
  projectId: string | null;
  projectTitle: string | null;
  taskId: string | null;
  taskTitle: string | null;
}

export const EMPTY_TARGET: FocusTarget = {
  projectId: null,
  projectTitle: null,
  taskId: null,
  taskTitle: null,
};

// Remembered between launches. Like the theme, this moves to the database
// together with the other settings.
const KEY = "dem-focus-target";
const EVENT = "dem-focus-target";

export function loadTarget(): FocusTarget {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<FocusTarget>;
      return {
        projectId: v.projectId ?? null,
        projectTitle: v.projectTitle ?? null,
        taskId: v.taskId ?? null,
        taskTitle: v.taskTitle ?? null,
      };
    }
  } catch {
    /* storage unavailable or corrupted: start empty */
  }
  return EMPTY_TARGET;
}

export function saveTarget(target: FocusTarget): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(target));
  } catch {
    /* storage unavailable */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<FocusTarget>(EVENT, { detail: target }));
  }
}

export function onTargetSaved(handler: (target: FocusTarget) => void): () => void {
  const listener = (event: Event) => handler((event as CustomEvent<FocusTarget>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function sameTarget(a: FocusTarget, b: FocusTarget): boolean {
  return (
    a.projectId === b.projectId &&
    a.projectTitle === b.projectTitle &&
    a.taskId === b.taskId &&
    a.taskTitle === b.taskTitle
  );
}
