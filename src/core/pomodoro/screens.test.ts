import { describe, expect, it } from "vitest";
import { redirectFor } from "./screens";

const focus = { kind: "focus" } as const;
const short = { kind: "short_break" } as const;
const long = { kind: "long_break" } as const;

const go = (pathname: string, active: Parameters<typeof redirectFor>[0]["active"], breakJustStarted = false) =>
  redirectFor({ pathname, active, breakJustStarted });

describe("deep focus screen", () => {
  it("stays while a focus session runs or is paused", () => {
    expect(go("/deep-focus", focus)).toBeNull();
  });
  it("goes back to the timer page when the session is over", () => {
    expect(go("/deep-focus", null)).toBe("/pomodoro");
  });
  it("hands over to the break screen when a break starts, short or long", () => {
    expect(go("/deep-focus", short)).toBe("/break");
    expect(go("/deep-focus", long)).toBe("/break");
  });
});

describe("break screen", () => {
  it("stays during a break", () => {
    expect(go("/break", short)).toBeNull();
    expect(go("/break", long)).toBeNull();
  });
  it("goes back to the timer page when the break ends, is skipped, or the next focus session starts", () => {
    expect(go("/break", null)).toBe("/pomodoro");
    expect(go("/break", focus)).toBe("/pomodoro");
  });
});

describe("timer page", () => {
  it("is taken over only at the moment a break starts", () => {
    expect(go("/pomodoro", short, true)).toBe("/break");
    expect(go("/pomodoro", long, true)).toBe("/break");
    // Someone who left the break screen on purpose is not pulled back.
    expect(go("/pomodoro", short, false)).toBeNull();
  });
  it("is left alone when a focus session starts or nothing runs", () => {
    expect(go("/pomodoro", focus, false)).toBeNull();
    expect(go("/pomodoro", null, false)).toBeNull();
  });
});

describe("other pages", () => {
  it("are never interrupted", () => {
    for (const path of ["/", "/inbox", "/next", "/projects/abc", "/habits", "/settings"]) {
      expect(go(path, short, true)).toBeNull();
      expect(go(path, null)).toBeNull();
    }
  });
});