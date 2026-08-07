import type { IconName } from "@/src/components/icons";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  matchPrefixes: string[];
};

/** Shared by BottomNav (mobile) and DesktopNav so the two can't drift apart. */
export const LEFT_ITEMS: NavItem[] = [
  {
    href: "/icecream/feed",
    label: "Home",
    icon: "GellogHome",
    matchPrefixes: ["/icecream/feed", "/feed"],
  },
  {
    href: "/map",
    label: "Map",
    icon: "GellogDirections",
    matchPrefixes: ["/map"],
  },
];

export const RIGHT_ITEMS: NavItem[] = [
  {
    href: "/search",
    label: "Search",
    icon: "GellogSearch",
    matchPrefixes: ["/search"],
  },
  {
    href: "/icecream/profile",
    label: "Profile",
    icon: "GellogProfile",
    matchPrefixes: ["/profile", "/icecream/profile"],
  },
];

export const NEW_LOG_HREF = "/icecream/logs/new";

/** The one route both navs hide on — the log flow owns the whole screen. */
export function isNavHiddenPath(pathname: string): boolean {
  return pathname.startsWith(NEW_LOG_HREF);
}

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  return item.matchPrefixes.some((prefix) => pathname.startsWith(prefix));
}
