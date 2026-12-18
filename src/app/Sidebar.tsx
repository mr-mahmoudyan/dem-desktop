import { NavLink } from "react-router";
import { useTranslation } from "@/app/i18n";
import { Icon } from "@/components/icons";
import { LogoMark } from "@/components/logo";
import { cn } from "@/lib/utils";
import { FOOT_NAV, MAIN_NAV, type NavItem } from "./nav";

function NavItemLink({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  const label = t(item.labelKey);
  return (
    <li>
      <NavLink
        to={item.to}
        title={label}
        className={({ isActive }) =>
          cn(
            "flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-muted-foreground outline-none transition-colors",
            "hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring",
            "max-xl:justify-center max-xl:px-0",
            isActive && "bg-secondary font-semibold text-foreground",
          )
        }
      >
        <Icon name={item.icon} />
        <span className="max-xl:sr-only">{label}</span>
      </NavLink>
    </li>
  );
}

export function Sidebar() {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("navigation.main")}
      className="flex w-16 flex-none flex-col gap-7 border-e border-border px-2 py-6 xl:w-[232px] xl:px-4"
    >
      <div className="flex items-center gap-2.5 px-2 max-xl:justify-center max-xl:px-0">
        <LogoMark />
        <span className="text-lg font-semibold tracking-[0.14em] max-xl:sr-only">
          DEM
        </span>
      </div>

      <ul className="flex flex-col gap-0.5">
        {MAIN_NAV.filter((i) => i.enabled).map((item) => (
          <NavItemLink key={item.id} item={item} />
        ))}
      </ul>

      <ul className="mt-auto flex flex-col gap-0.5">
        {FOOT_NAV.filter((i) => i.enabled).map((item) => (
          <NavItemLink key={item.id} item={item} />
        ))}
      </ul>
    </nav>
  );
}