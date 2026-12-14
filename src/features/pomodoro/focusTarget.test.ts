// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ all: vi.fn(), set: vi.fn(), onChanged: vi.fn() }));
vi.mock("@/platform/settingsRepository", () => ({ settingsRepository: repo }));

import { getSettings, replaceSettings } from "@/app/settingsStore";
import { DEFAULT_SETTINGS } from "@/core/settings/logic";
import { EMPTY_TARGET, loadTarget, onTargetSaved, sameTarget, saveTarget, type FocusTarget } from "./focusTarget";

const target: FocusTarget = { projectId: "p", projectTitle: "Website", taskId: "t", taskTitle: "Write copy" };

beforeEach(() => {
  repo.set.mockResolvedValue("");
  replaceSettings(DEFAULT_SETTINGS);
});
afterEach(() => {
  replaceSettings(DEFAULT_SETTINGS);
  vi.clearAllMocks();
});

describe("focus target", () => {
  it("starts empty", () => {
    expect(loadTarget()).toEqual(EMPTY_TARGET);
  });

  it("is saved in the settings and loaded again", () => {
    saveTarget(target);
    expect(loadTarget()).toEqual(target);
    expect(repo.set).toHaveBeenCalledWith("focus.target", JSON.stringify(target));
    expect(JSON.parse(getSettings()["focus.target"])).toEqual(target);
  });

  it("fills in what a saved target lacks, and ignores damaged text", () => {
    replaceSettings({ ...DEFAULT_SETTINGS, "focus.target": '{"taskTitle":"Only a task"}' });
    expect(loadTarget()).toEqual({ ...EMPTY_TARGET, taskTitle: "Only a task" });
    replaceSettings({ ...DEFAULT_SETTINGS, "focus.target": "{not json" });
    expect(loadTarget()).toEqual(EMPTY_TARGET);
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

  it("still tells listeners when the database cannot save it", async () => {
    repo.set.mockRejectedValue("database is locked");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const seen = vi.fn();
    const stop = onTargetSaved(seen);
    saveTarget(target);
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    stop();
    warn.mockRestore();
    expect(seen).toHaveBeenCalledWith(target);
  });

  it("compares by value", () => {
    expect(sameTarget(target, { ...target })).toBe(true);
    expect(sameTarget(target, { ...target, taskId: "other" })).toBe(false);
    expect(sameTarget(EMPTY_TARGET, target)).toBe(false);
  });
});