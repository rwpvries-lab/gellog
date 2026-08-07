"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { Icon } from "@/src/components/icons";
import { GellogLogo } from "./GellogLogo";
import {
  LEFT_ITEMS,
  NEW_LOG_HREF,
  RIGHT_ITEMS,
  isNavHiddenPath,
  isNavItemActive,
  type NavItem,
} from "./navItems";

function NavLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const isActive = isNavItemActive(item, pathname);

  return (
    <Link
      href={item.href}
      aria-current={isActive ? "page" : undefined}
      className="pressable flex min-h-[44px] items-center gap-2 rounded-full px-3 font-sans text-sm font-medium transition-opacity hover:opacity-80"
      style={{
        color: isActive ? "var(--color-teal)" : "var(--color-text-secondary)",
      }}
    >
      <Icon
        name={item.icon}
        size={20}
        color="currentColor"
        strokeWidth={isActive ? 2.25 : 1.75}
      />
      {item.label}
    </Link>
  );
}

/**
 * Top navigation for laptop-width screens. The bottom tab bar is the only
 * navigation the app had, and a bottom-docked bar reads as a phone control on
 * a desktop window — but it couldn't simply be hidden, since nothing else
 * navigates. This takes over from `lg:` up, where BottomNav hides itself.
 *
 * Items come from the shared navItems module so the two bars stay in step.
 */
export function DesktopNav() {
  const pathname = usePathname();
  if (isNavHiddenPath(pathname)) {
    return null;
  }

  return (
    <header
      className="sticky top-0 z-30 hidden lg:block"
      style={{
        background: "var(--color-surface)",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <nav className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-2.5">
        <Link
          href="/icecream/feed"
          aria-label="Gellog — home"
          className="pressable flex shrink-0 items-center gap-2.5 rounded-full transition-opacity hover:opacity-80"
        >
          <GellogLogo size={36} />
          <span className="font-serif text-lg font-semibold text-[color:var(--color-text-primary)]">
            Gellog
          </span>
        </Link>

        <div className="flex flex-1 items-center gap-1">
          {[...LEFT_ITEMS, ...RIGHT_ITEMS].map((item) => (
            <NavLink key={item.href} item={item} />
          ))}
        </div>

        <Link
          href={NEW_LOG_HREF}
          className="pressable flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 font-sans text-sm font-semibold transition hover:brightness-110"
          style={{
            background: "var(--color-teal)",
            color: "var(--color-on-brand)",
            boxShadow:
              "0 2px 12px color-mix(in srgb, var(--color-teal) 40%, transparent)",
          }}
        >
          <Plus size={18} strokeWidth={2.5} aria-hidden />
          Log a gelato
        </Link>
      </nav>
    </header>
  );
}
