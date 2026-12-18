import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useTranslation } from "@/app/i18n";

export default function App() {
  const { t } = useTranslation();
  const [dark, setDark] = useState(false);
  document.documentElement.classList.toggle("dark", dark);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6">
      <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
        {t("app.tagline")}
      </span>
      <div className="font-display font-light text-[104px] leading-none">16:42</div>
      <Progress value={40} className="w-64 [&>div]:bg-mark" />
      <Button onClick={() => setDark(!dark)}>{t("app.toggleDark")}</Button>
    </main>
  );
}