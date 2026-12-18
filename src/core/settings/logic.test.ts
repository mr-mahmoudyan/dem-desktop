import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, LIMITS, parseSettings, parseWholeNumber, timerConfig, toRaw, validate } from "./logic";

describe("parseSettings", () => {
  it("uses the defaults for everything that was never saved", () => {
    expect(parseSettings({})).toEqual(DEFAULT_SETTINGS);
  });

  it("reads what was saved", () => {
    const s = parseSettings({
      "timer.focus_minutes": "50",
      "timer.short_break_minutes": "10",
      "timer.long_break_minutes": "30",
      "timer.sessions_before_long_break": "3",
      "timer.auto_start_breaks": "false",
      "timer.auto_start_focus": "true",
      "appearance.theme": "dark",
      "appearance.language": "zh",
      "notifications.desktop": "false",
      "notifications.sound": "false",
      "focus.target": '{"taskTitle":"x"}',
    });
    expect(s).toEqual({
      "timer.focus_minutes": 50,
      "timer.short_break_minutes": 10,
      "timer.long_break_minutes": 30,
      "timer.sessions_before_long_break": 3,
      "timer.auto_start_breaks": false,
      "timer.auto_start_focus": true,
      "appearance.theme": "dark",
      "appearance.language": "zh",
      "notifications.desktop": false,
      "notifications.sound": false,
      "focus.target": '{"taskTitle":"x"}',
    });
  });

  it("falls back to the default for damaged or out-of-range values", () => {
    const s = parseSettings({
      "timer.focus_minutes": "0",
      "timer.short_break_minutes": "abc",
      "timer.long_break_minutes": "9999",
      "timer.sessions_before_long_break": "2.5",
      "timer.auto_start_breaks": "yes",
      "appearance.theme": "sepia",
    });
    expect(s).toEqual(DEFAULT_SETTINGS);
  });

  it("survives a round trip through stored text", () => {
    const changed = { ...DEFAULT_SETTINGS, "timer.focus_minutes": 45, "appearance.theme": "light" as const, "notifications.sound": false };
    expect(parseSettings(toRaw(changed))).toEqual(changed);
  });
});

describe("validate", () => {
  it("accepts the limits and refuses what is outside them, with a message that says why", () => {
    expect(validate("timer.focus_minutes", 1)).toBeNull();
    expect(validate("timer.focus_minutes", 180)).toBeNull();
    expect(validate("timer.focus_minutes", 0)).toBe("Focus length must be between 1 and 180 minutes");
    expect(validate("timer.focus_minutes", 181)).toBe("Focus length must be between 1 and 180 minutes");
    expect(validate("timer.short_break_minutes", 61)).toBe("Short break must be between 1 and 60 minutes");
    expect(validate("timer.long_break_minutes", 121)).toBe("Long break must be between 1 and 120 minutes");
    expect(validate("timer.sessions_before_long_break", 13)).toBe("Sessions before a long break must be between 1 and 12 sessions");
    expect(validate("timer.focus_minutes", 2.5)).not.toBeNull();
  });

  it("only allows the three themes", () => {
    expect(validate("appearance.theme", "dark")).toBeNull();
    expect(validate("appearance.theme", "sepia" as never)).toBe("Choose Light, Dark or System");
  });

  it("only allows supported appearance languages", () => {
    expect(validate("appearance.language", "zh")).toBeNull();
    expect(validate("appearance.language", "es")).toBeNull();
    expect(validate("appearance.language", "ckb")).toBeNull();
    expect(validate("appearance.language", "fa")).toBeNull();
    for (const language of ["ar", "fr", "it", "de", "ja", "ko", "tr", "hi", "id", "pt", "ru", "th"]) {
      expect(validate("appearance.language", language as never)).toBeNull();
    }
    expect(validate("appearance.language", "ckb-IR" as never)).toBe(
      "Choose a supported language",
    );
    expect(parseSettings({ "appearance.language": "invalid" })["appearance.language"]).toBe("system");
  });

  it("keeps the same limits as the backend", () => {
    expect(Object.fromEntries(Object.entries(LIMITS).map(([k, v]) => [k, [v.min, v.max]]))).toEqual({
      "timer.focus_minutes": [1, 180],
      "timer.short_break_minutes": [1, 60],
      "timer.long_break_minutes": [1, 120],
      "timer.sessions_before_long_break": [1, 12],
    });
  });
});

describe("parseWholeNumber", () => {
  it("accepts digits only", () => {
    expect(parseWholeNumber("25")).toBe(25);
    expect(parseWholeNumber(" 025 ")).toBe(25);
    for (const bad of ["", " ", "2 5", "25.5", "-5", "+5", "abc", "25 min", "12345"]) {
      expect(parseWholeNumber(bad), bad).toBeNull();
    }
  });
});

describe("timerConfig", () => {
  it("turns minutes into seconds and carries the rounds and auto-start switches", () => {
    expect(timerConfig(DEFAULT_SETTINGS)).toEqual({
      durationSeconds: { focus: 1500, short_break: 300, long_break: 900 },
      sessionsPerCycle: 4,
      autoStartBreaks: true,
      autoStartFocus: false,
    });
    const custom = timerConfig({ ...DEFAULT_SETTINGS, "timer.focus_minutes": 50, "timer.sessions_before_long_break": 2, "timer.auto_start_focus": true });
    expect(custom.durationSeconds.focus).toBe(3000);
    expect(custom.sessionsPerCycle).toBe(2);
    expect(custom.autoStartFocus).toBe(true);
  });
});