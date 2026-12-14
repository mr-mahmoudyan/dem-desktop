// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_TARGET, loadTarget, onTargetSaved, sameTarget, saveTarget, type FocusTarget } from "./focusTarget";

const target: FocusTarget = { projectId: "p", projectTitle: "Website", taskId: "t", taskTitle: "Write copy" };

afterEach(() => localStorage.clear());

describe("focus target", () => {
  it("is remembered and loaded again", () => {
    saveTarget(target);
    expect(loadTarget()).toEqual(target);
  });

  it("tells listeners when it is saved, and stops after they unsubscribe", () => {
    const seen = vi.fn();
    const stop = onTargetSaved(seen);
    saveTarget(target);
    expect(seen).toHaveBeenCalledWith(target);
    stop();
    saveTarget(EMPTY_TARGET);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("still tells listeners when the storage is unavailable", () => {
    const seen = vi.fn();
    const stop = onTargetSaved(seen);
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    saveTarget(target);
    spy.mockRestore();
    stop();
    expect(seen).toHaveBeenCalledWith(target);
  });

  it("compares by value", () => {
    expect(sameTarget(target, { ...target })).toBe(true);
    expect(sameTarget(target, { ...target, taskId: "other" })).toBe(false);
    expect(sameTarget(EMPTY_TARGET, target)).toBe(false);
  });
});