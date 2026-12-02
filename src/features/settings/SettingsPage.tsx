import { Button } from "@/components/ui/button";
import { setTheme, useTheme, type ThemeSetting } from "@/app/theme";

const OPTIONS: { value: ThemeSetting; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function SettingsPage() {
  const theme = useTheme();

  return (
    <div className="flex max-w-xl flex-col gap-6 p-8">
      <h1 className="text-[26px] font-semibold">Settings</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
          Appearance
        </h2>
        <div
          role="group"
          aria-label="Theme"
          className="flex w-fit gap-1 rounded-full bg-secondary p-1"
        >
          {OPTIONS.map((o) => (
            <Button
              key={o.value}
              variant={theme === o.value ? "outline" : "ghost"}
              aria-pressed={theme === o.value}
              onClick={() => setTheme(o.value)}
              className="min-h-11 rounded-full px-5"
            >
              {o.label}
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}