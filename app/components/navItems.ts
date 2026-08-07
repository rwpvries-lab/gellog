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

export type OwnedSalon = { place_id: string; salon_name: string | null };

/**
 * Where the nav's salon button should go, or null when it shouldn't render.
 *
 * One salon is the common case and an interstitial list of one is just a wasted
 * tap, so that goes straight to the dashboard. Several routes to /my-salons,
 * which already lists them and links each to its own dashboard.
 */
export function salonNavTarget(salons: OwnedSalon[]): string | null {
  if (salons.length === 0) return null;
  if (salons.length === 1) {
    return `/salon/${encodeURIComponent(salons[0].place_id)}/dashboard`;
  }
  return "/my-salons";
}

/** Button label: the salon's own name when there's exactly one to name. */
export function salonNavLabel(salons: OwnedSalon[]): string {
  if (salons.length === 1) return salons[0].salon_name?.trim() || "My salon";
  return "My salons";
}
