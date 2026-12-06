import { describe, expect, it } from "vitest";
import { formatElapsed, formatHm, periodStarts } from "@/core/time";

describe("periodStarts", () => {
  it("finds today, the Monday of this week, and the 1st of the month", () => {
    const wednesday = new Date(2026, 11, 2, 15, 30); // Wed 2 Dec 2026
    const p = periodStarts(wednesday);
    expect(p.today).toBe(new Date(2026, 11, 2).getTime());
    expect(p.week).toBe(new Date(2026, 10, 30).getTime()); // Mon 30 Nov
    expect(p.month).toBe(new Date(2026, 11, 1).getTime());
  });
  it("treats Sunday as the last day of the week, and Monday as its first", () => {
    expect(periodStarts(new Date(2026, 11, 6, 23, 59)).week).toBe(new Date(2026, 10, 30).getTime());
    expect(periodStarts(new Date(2026, 11, 7, 0, 1)).week).toBe(new Date(2026, 11, 7).getTime());
  });
});

describe("formatHm", () => {
  it("matches the design: 0h 40m, 12h 40m, 31h 05m", () => {
    expect(formatHm(40 * 60_000)).toBe("0h 40m");
    expect(formatHm(0)).toBe("0h 00m");
    expect(formatHm((12 * 60 + 40) * 60_000)).toBe("12h 40m");
    expect(formatHm((31 * 60 + 5) * 60_000)).toBe("31h 05m");
  });
  it("rounds down to whole minutes", () => {
    expect(formatHm(59_999)).toBe("0h 00m");
    expect(formatHm(-5)).toBe("0h 00m");
  });
});

describe("formatElapsed", () => {
  it("rounds down", () => {
    expect(formatElapsed(0)).toBe("00:00");
    expect(formatElapsed(498_999)).toBe("08:18");
    expect(formatElapsed(-1)).toBe("00:00");
  });
});
