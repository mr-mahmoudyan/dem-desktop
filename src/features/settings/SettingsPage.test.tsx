// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ all: vi.fn(), set: vi.fn(), onChanged: vi.fn() }));
vi.mock("@/platform/settingsRepository", () => ({ settingsRepository: repo }));

import { getSettings, replaceSettings } from "@/app/settingsStore";
import { DEFAULT_SETTINGS } from "@/core/settings/logic";
import { SettingsPage } from "./SettingsPage";

beforeAll(() => {
  window.matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
});
beforeEach(() => {
  repo.set.mockImplementation(async (_k: string, v: string) => v);
  replaceSettings(DEFAULT_SETTINGS);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const field = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;

describe("Focus timer", () => {
  it("shows the lengths from the design, with their units", () => {
    render(<SettingsPage />);
    expect(field("Focus length").value).toBe("25");
    expect(field("Short break").value).toBe("5");
    expect(field("Long break").value).toBe("15");
    expect(field("Sessions before a long break").value).toBe("4");
    expect(screen.getByText("Time for one focus session")).toBeTruthy();
    expect(screen.getByText("Between focus sessions")).toBeTruthy();
    expect(screen.getByText("After a full round of sessions")).toBeTruthy();
    expect(screen.getAllByText("minutes").length).toBe(3);
    expect(screen.getByText("sessions")).toBeTruthy();
  });

  it("saves a length when you leave the field", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.clear(field("Focus length"));
    await user.type(field("Focus length"), "50");
    await user.tab();
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("timer.focus_minutes", "50"));
    expect(getSettings()["timer.focus_minutes"]).toBe(50);
  });

  it("saves with Enter too, and each field has its own setting", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.clear(field("Short break"));
    await user.type(field("Short break"), "10{Enter}");
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("timer.short_break_minutes", "10"));
    await user.clear(field("Long break"));
    await user.type(field("Long break"), "30{Enter}");
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("timer.long_break_minutes", "30"));
    await user.clear(field("Sessions before a long break"));
    await user.type(field("Sessions before a long break"), "3{Enter}");
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("timer.sessions_before_long_break", "3"));
  });

  it("does not save when nothing changed", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(field("Focus length"));
    await user.tab();
    expect(repo.set).not.toHaveBeenCalled();
  });

  it("explains a value that is not a whole number and puts the old one back", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.clear(field("Focus length"));
    await user.type(field("Focus length"), "25 min");
    await user.tab();
    expect((await screen.findByRole("alert")).textContent).toBe("Focus length must be a whole number");
    expect(field("Focus length").value).toBe("25");
    expect(repo.set).not.toHaveBeenCalled();
  });

  it("explains a value outside the limits and puts the old one back", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.clear(field("Focus length"));
    await user.type(field("Focus length"), "181");
    await user.tab();
    expect((await screen.findByRole("alert")).textContent).toBe("Focus length must be between 1 and 180 minutes");
    expect(field("Focus length").value).toBe("25");

    await user.clear(field("Sessions before a long break"));
    await user.type(field("Sessions before a long break"), "0");
    await user.tab();
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBe(2));
    expect(field("Sessions before a long break").value).toBe("4");
  });

  it("clears the message once a good value is saved", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.clear(field("Focus length"));
    await user.type(field("Focus length"), "0");
    await user.tab();
    await screen.findByRole("alert");
    await user.clear(field("Focus length"));
    await user.type(field("Focus length"), "30");
    await user.tab();
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("shows the reason when the database refuses, and keeps the old value", async () => {
    repo.set.mockRejectedValue("The number is out of range");
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.clear(field("Focus length"));
    await user.type(field("Focus length"), "30");
    await user.tab();
    expect((await screen.findByRole("alert")).textContent).toBe("The number is out of range");
    await waitFor(() => expect(field("Focus length").value).toBe("25"));
  });

  it("follows a change made in another window", () => {
    render(<SettingsPage />);
    act(() => replaceSettings({ ...DEFAULT_SETTINGS, "timer.focus_minutes": 40 }));
    expect(field("Focus length").value).toBe("40");
  });
});

describe("switches", () => {
  const sw = (name: string) => screen.getByRole("switch", { name }) as HTMLInputElement;

  it("start with the defaults from the design: breaks on, focus off", () => {
    render(<SettingsPage />);
    expect(sw("Start breaks automatically").checked).toBe(true);
    expect(sw("Start focus automatically").checked).toBe(false);
    expect(sw("Desktop notification").checked).toBe(true);
    expect(sw("Sound").checked).toBe(true);
    expect(screen.getByText("Begin the break when a session ends")).toBeTruthy();
    expect(screen.getByText("Begin the next session when a break ends")).toBeTruthy();
    expect(screen.getByText("Tell me when a session or break ends")).toBeTruthy();
    expect(screen.getByText("Play a soft sound at the end")).toBeTruthy();
  });

  it("save each one under its own key", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(sw("Start breaks automatically"));
    await waitFor(() => expect(repo.set).toHaveBeenLastCalledWith("timer.auto_start_breaks", "false"));
    await user.click(sw("Start focus automatically"));
    await waitFor(() => expect(repo.set).toHaveBeenLastCalledWith("timer.auto_start_focus", "true"));
    await user.click(sw("Desktop notification"));
    await waitFor(() => expect(repo.set).toHaveBeenLastCalledWith("notifications.desktop", "false"));
    await user.click(sw("Sound"));
    await waitFor(() => expect(repo.set).toHaveBeenLastCalledWith("notifications.sound", "false"));
    expect(sw("Sound").checked).toBe(false);
  });

  it("go back and say why when the save fails", async () => {
    repo.set.mockRejectedValue("database is locked");
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(sw("Sound"));
    expect((await screen.findByRole("alert")).textContent).toBe("database is locked");
    await waitFor(() => expect(sw("Sound").checked).toBe(true));
  });
});

describe("Appearance", () => {
  it("offers Light, Dark and System, in that order, with the current one pressed", () => {
    render(<SettingsPage />);
    const group = screen.getByRole("group", { name: "Theme" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Light", "Dark", "System"]);
    expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "true"]);
  });

  it("saves the theme you choose", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByRole("button", { name: "Dark" }));
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("appearance.theme", "dark"));
    expect(screen.getByRole("button", { name: "Dark" }).getAttribute("aria-pressed")).toBe("true");
    expect(
      within(screen.getByRole("group", { name: "Theme" }))
        .getByRole("button", { name: "System" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("uses the language dropdown with native language names and saves the selection", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    const selector = screen.getByRole("combobox", { name: "Language" });
    await user.click(selector);
    await user.click(await screen.findByRole("option", { name: "🇨🇳 中文" }));
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("appearance.language", "zh"));
  });

  it("saves Spanish from the language dropdown", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    await user.click(await screen.findByRole("option", { name: "🇪🇸 Español" }));
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("appearance.language", "es"));
  });

  it("saves Sorani Kurdish from the language dropdown", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    const option = await screen.findByRole("option", { name: "کوردیی سۆرانی" });
    expect(option.querySelector("svg")).not.toBeNull();
    await user.click(option);
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("appearance.language", "ckb"));
  });

  it("saves Persian from the language dropdown", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    const option = await screen.findByRole("option", { name: "فارسی" });
    expect(option.querySelector("svg")).not.toBeNull();
    await user.click(option);
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("appearance.language", "fa"));
  });

  it("offers and saves additional languages", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    await user.click(await screen.findByRole("option", { name: "🇸🇦 العربية" }));
    await waitFor(() => expect(repo.set).toHaveBeenCalledWith("appearance.language", "ar"));
  });
});

describe("page", () => {
  it("lists the sections in a side menu and marks the one you picked", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    const nav = within(screen.getByRole("navigation", { name: "Settings" }));
    expect(nav.getAllByRole("link").map((a) => a.textContent)).toEqual(["Focus timer", "Appearance", "Notifications", "Data"]);
    expect(nav.getByRole("link", { name: "Focus timer" }).getAttribute("aria-current")).toBe("page");
    await user.click(nav.getByRole("link", { name: "Notifications" }));
    expect(nav.getByRole("link", { name: "Notifications" }).getAttribute("aria-current")).toBe("page");
    expect(nav.getByRole("link", { name: "Focus timer" }).hasAttribute("aria-current")).toBe(false);
  });

  it("says where the data lives", () => {
    render(<SettingsPage />);
    expect(screen.getByText("Your data is kept on this device")).toBeTruthy();
    expect(screen.getByText("Local")).toBeTruthy();
  });
});