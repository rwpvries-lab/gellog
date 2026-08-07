"use client";

import { PlaceholderScoop } from "@/src/components/Gelato/PlaceholderScoop";
import { createClient } from "@/src/lib/supabase/client";
import { checkGeolocationPermission, getCurrentPosition } from "@/src/lib/geolocation";
import { LocationPermissionBanner } from "@/src/components/LocationPermissionBanner";
import { ICE_CREAM_AUTOCOMPLETE_DESCRIPTION_TERMS } from "@/src/lib/looksLikeIceCreamSalon";
import { LOCATION_DENIED_USER_MESSAGE } from "@/src/lib/locationMessages";
import { useEffect, useRef, useState } from "react";

type Prediction = {
  place_id: string;
  description?: string;
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
};

export type SalonData = {
  salon_name: string;
  salon_place_id: string | null;
  salon_address: string | null;
  salon_lat: number | null;
  salon_lng: number | null;
  salon_city: string | null;
};

type SalonInputProps = {
  value: string;
  onPlaceSelect: (data: SalonData) => void;
  userId: string;
  onOpenMap?: () => void;
};

type RecentSalon = {
  name: string;
  place_id: string | null;
  city: string | null;
};

type DropdownItem =
  | { type: "place"; prediction: Prediction }
  | { type: "recent"; salon: RecentSalon };

function predictionMainText(p: Prediction): string {
  return (
    p.structured_formatting?.main_text?.trim() ||
    p.description?.split(",")[0]?.trim() ||
    "Salon"
  );
}

function predictionSecondaryText(p: Prediction): string {
  return p.structured_formatting?.secondary_text?.trim() ?? "";
}

function narrowAutocompletePredictions(raw: Prediction[]): Prediction[] {
  const filtered = raw.filter((r) => {
    const desc = (r.description ?? "").toLowerCase();
    return ICE_CREAM_AUTOCOMPLETE_DESCRIPTION_TERMS.some((term) =>
      desc.includes(term),
    );
  });
  return filtered.length > 0 ? filtered : raw;
}

export function SalonInput({ value, onPlaceSelect, userId, onOpenMap }: SalonInputProps) {
  const [items, setItems] = useState<DropdownItem[]>([]);
  const [recentSalons, setRecentSalons] = useState<RecentSalon[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const userLocationRef = useRef<{ lat: number; lng: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [addFormName, setAddFormName] = useState("");
  const [addFormAddress, setAddFormAddress] = useState("");
  const [addFormCity, setAddFormCity] = useState("");
  const [addFormLat, setAddFormLat] = useState<number | null>(null);
  const [addFormLng, setAddFormLng] = useState<number | null>(null);
  const [addFormSubmitting, setAddFormSubmitting] = useState(false);
  const [locatingMe, setLocatingMe] = useState(false);
  const [addToast, setAddToast] = useState(false);
  const [addFormLocationBanner, setAddFormLocationBanner] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("ice_cream_logs")
      .select("salon_name, salon_place_id, salon_city")
      .eq("user_id", userId)
      .order("visited_at", { ascending: false })
      .limit(30)
      .then(({ data }) => {
        if (!data) return;
        const seen = new Set<string>();
        const unique: RecentSalon[] = [];
        for (const row of data) {
          if (row.salon_name && !seen.has(row.salon_name)) {
            seen.add(row.salon_name);
            unique.push({ name: row.salon_name, place_id: row.salon_place_id ?? null, city: row.salon_city ?? null });
            if (unique.length >= 3) break;
          }
        }
        setRecentSalons(unique);
      });
  }, [userId]);

  // Silently bias predictions toward the user's location when permission is
  // already granted — never prompt for it from this screen. Without this the
  // ref only ever got set by the "add salon manually" locate button, so in
  // practice autocomplete ran unbiased. Mirrors Step1_SalonDate.
  useEffect(() => {
    if (!navigator.geolocation) return;
    let cancelled = false;
    void checkGeolocationPermission().then((state) => {
      if (cancelled || state !== "granted") return;
      getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          userLocationRef.current = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
        },
        () => {},
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  async function fetchPredictions(input: string) {
    const url = new URL("/api/places/autocomplete", window.location.origin);
    url.searchParams.set("input", input);
    const loc = userLocationRef.current;
    if (loc) {
      url.searchParams.set("locationBias", `circle:50000@${loc.lat},${loc.lng}`);
    }
    try {
      const response = await fetch(url.toString());
      if (!response.ok) return;
      const data = await response.json();
      if (data.status !== "OK" && data.status !== "ZERO_RESULTS") return;
      const raw: Prediction[] = data.predictions ?? [];
      const predictions = narrowAutocompletePredictions(raw).slice(0, 5);
      setItems(predictions.map((p) => ({ type: "place" as const, prediction: p })));
      setActiveIdx(-1);
      setOpen(true);
    } catch {
      // silently fall back — user can still type freely
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    onPlaceSelect({
      salon_name: val,
      salon_place_id: null,
      salon_address: null,
      salon_lat: null,
      salon_lng: null,
      salon_city: null,
    });

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (val.length === 0) {
      if (recentSalons.length > 0) {
        setItems(recentSalons.map((salon) => ({ type: "recent" as const, salon })));
        setOpen(true);
      } else {
        setItems([]);
        setOpen(false);
      }
      return;
    }

    if (val.length < 2) {
      setItems([]);
      setOpen(false);
      return;
    }

    debounceRef.current = setTimeout(() => {
      fetchPredictions(val);
    }, 300);
  }

  function handleFocus() {
    if (!value && recentSalons.length > 0) {
      setItems(recentSalons.map((salon) => ({ type: "recent" as const, salon })));
      setOpen(true);
    }
  }

  async function selectPlace(placeId: string, name: string) {
    setOpen(false);
    try {
      const url = new URL("/api/places/details", window.location.origin);
      url.searchParams.set("place_id", placeId);
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("details failed");
      const data = await response.json();
      const result = data.result;
      const lat: number | null = result?.geometry?.location?.lat ?? null;
      const lng: number | null = result?.geometry?.location?.lng ?? null;
      const address: string | null = result?.formatted_address ?? null;
      let city: string | null = null;
      if (result?.address_components) {
        for (const component of result.address_components as { types: string[]; long_name: string }[]) {
          if (component.types.includes("locality")) {
            city = component.long_name;
            break;
          }
        }
      }
      onPlaceSelect({ salon_name: name, salon_place_id: placeId, salon_address: address, salon_lat: lat, salon_lng: lng, salon_city: city });
    } catch {
      onPlaceSelect({ salon_name: name, salon_place_id: placeId, salon_address: null, salon_lat: null, salon_lng: null, salon_city: null });
    }
  }

  function selectRecent(salon: RecentSalon) {
    onPlaceSelect({ salon_name: salon.name, salon_place_id: salon.place_id, salon_address: null, salon_lat: null, salon_lng: null, salon_city: salon.city });
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!open || items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter" && activeIdx >= 0) {
      e.preventDefault();
      const item = items[activeIdx];
      if (item.type === "place") {
        selectPlace(item.prediction.place_id, predictionMainText(item.prediction));
      } else {
        selectRecent(item.salon);
      }
    }
  }

  function handleOpenAddForm() {
    setOpen(false);
    setAddFormName(value);
    setAddFormAddress("");
    setAddFormCity("");
    setAddFormLat(null);
    setAddFormLng(null);
    setAddFormLocationBanner(null);
    setShowAddForm(true);
  }

  async function handleLocateMe() {
    if (!navigator.geolocation) {
      setAddFormLocationBanner("Location isn't supported in this browser.");
      return;
    }
    setAddFormLocationBanner(null);
    setLocatingMe(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        getCurrentPosition(resolve, reject, {
          timeout: 8000,
          maximumAge: 0,
        }),
      );
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      userLocationRef.current = { lat, lng };
      setAddFormLat(lat);
      setAddFormLng(lng);

      const url = new URL("/api/places/reverse-geocode", window.location.origin);
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lng", String(lng));
      const res = await fetch(url.toString());
      if (res.ok) {
        const data = await res.json();
        const result = data.results?.[0];
        if (result) {
          setAddFormAddress(result.formatted_address ?? "");
          const locality = result.address_components?.find((c: { types: string[] }) =>
            c.types.includes("locality"),
          );
          if (locality) setAddFormCity(locality.long_name);
        }
      }
    } catch (e: unknown) {
      const code = (e as GeolocationPositionError | undefined)?.code;
      if (code === 1) {
        setAddFormLocationBanner(LOCATION_DENIED_USER_MESSAGE);
      }
    } finally {
      setLocatingMe(false);
    }
  }

  async function handleAddSalonSubmit() {
    if (!addFormName.trim()) return;
    setAddFormSubmitting(true);
    try {
      const supabase = createClient();
      const syntheticPlaceId = `user_sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await supabase.from("salon_profiles").insert({
        place_id: syntheticPlaceId,
        salon_name: addFormName.trim(),
        salon_address: addFormAddress.trim() || null,
        salon_city: addFormCity.trim() || null,
        salon_lat: addFormLat,
        salon_lng: addFormLng,
        is_user_submitted: true,
        submitted_by: userId,
        is_claimed: false,
      });
      onPlaceSelect({
        salon_name: addFormName.trim(),
        salon_place_id: null,
        salon_address: addFormAddress.trim() || null,
        salon_lat: null,
        salon_lng: null,
        salon_city: addFormCity.trim() || null,
      });
      setShowAddForm(false);
      setAddToast(true);
      setTimeout(() => setAddToast(false), 3500);
    } finally {
      setAddFormSubmitting(false);
    }
  }

  const showRecentHeader = items.length > 0 && items[0].type === "recent";

  const hasExactMatch = items.some((item) => {
    const name = item.type === "place" ? predictionMainText(item.prediction) : item.salon.name;
    return name.toLowerCase() === value.toLowerCase();
  });
  const showAddRow = value.length >= 3 && !hasExactMatch;

  return (
    <div ref={containerRef} className="relative">
      <input
        id="salon-name"
        type="text"
        value={value}
        onChange={handleInputChange}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        placeholder="e.g. Gelateria Roma"
        autoComplete="off"
        className={`w-full rounded-2xl border border-[color:var(--border-default)] bg-[color:var(--surface-elevated-alt)] px-3 py-2.5 text-sm text-[color:var(--text-primary)] placeholder-[color:var(--text-tertiary)] shadow-sm focus:border-[color:var(--brand-secondary)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-secondary)]${onOpenMap ? " pr-10" : ""}`}
      />
      {onOpenMap && (
        <button
          type="button"
          onClick={onOpenMap}
          title="Choose on map"
          className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-xl text-base transition hover:bg-[color:var(--surface-elevated-alt)]"
        >
          🗺
        </button>
      )}
      {open && (items.length > 0 || showAddRow) && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-2xl bg-[color:var(--surface-elevated)] shadow-lg ring-1 ring-[color:var(--border-default)]">
          {showRecentHeader && (
            <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--text-tertiary)]">
              Recent visits
            </div>
          )}
          {items.map((item, i) => {
            const isActive = i === activeIdx;
            if (item.type === "recent") {
              return (
                <button
                  key={`recent-${item.salon.name}`}
                  type="button"
                  onMouseDown={() => selectRecent(item.salon)}
                  className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm transition ${
                    isActive ? "bg-[color:var(--brand-secondary-bg)]" : "hover:bg-[color:var(--brand-secondary-bg)]"
                  }`}
                >
                  <span className="text-[color:var(--text-tertiary)]">🕐</span>
                  <span className="font-medium text-[color:var(--text-primary)]">{item.salon.name}</span>
                </button>
              );
            }
            const main = predictionMainText(item.prediction);
            const secondary = predictionSecondaryText(item.prediction);
            return (
              <button
                key={item.prediction.place_id}
                type="button"
                onMouseDown={() =>
                  selectPlace(item.prediction.place_id, main)
                }
                className={`flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition ${
                  isActive ? "bg-[color:var(--brand-secondary-bg)]" : "hover:bg-[color:var(--brand-secondary-bg)]"
                }`}
              >
                <span className="flex items-center gap-1.5 font-semibold text-[color:var(--text-primary)]">
                  <PlaceholderScoop size={20} seed={`salon-ac-${item.prediction.place_id}`} className="shrink-0" />
                  {main}
                </span>
                <span className="text-xs text-[color:var(--text-tertiary)]">{secondary}</span>
              </button>
            );
          })}
          {showAddRow && (
            <button
              type="button"
              onMouseDown={handleOpenAddForm}
              className="flex w-full items-center gap-2 border-t border-[color:var(--border-default)] px-3 py-2.5 text-left text-sm transition hover:bg-[color:var(--brand-secondary-bg)]"
            >
              <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-secondary-bg)] text-xs font-bold text-[color:var(--brand-secondary)]">
                +
              </span>
              <span className="text-[color:var(--text-secondary)]">
                Add <span className="font-semibold text-[color:var(--text-primary)]">&quot;{value}&quot;</span> as a new salon
              </span>
            </button>
          )}
        </div>
      )}

      {/* Add salon bottom sheet */}
      {showAddForm && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-[color:var(--color-backdrop)]"
            onClick={() => setShowAddForm(false)}
          />
          <div className="relative flex max-h-[60vh] flex-col rounded-t-[20px] bg-[color:var(--surface-elevated)] shadow-2xl ring-1 ring-[color:var(--border-default)]">
            {/* Handle */}
            <div className="flex flex-shrink-0 items-center justify-between px-5 py-4">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-sm text-[color:var(--text-secondary)]"
              >
                Cancel
              </button>
              <span className="text-sm font-semibold text-[color:var(--text-primary)]">Add a new salon</span>
              <div className="w-14" />
            </div>
            <div className="overflow-y-auto px-5 pb-8">
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-[color:var(--text-primary)]">
                    Salon name
                  </label>
                  <input
                    type="text"
                    value={addFormName}
                    onChange={(e) => setAddFormName(e.target.value)}
                    autoFocus
                    className="w-full rounded-2xl border border-[color:var(--border-default)] bg-[color:var(--surface-elevated-alt)] px-3 py-2.5 text-sm text-[color:var(--text-primary)] focus:border-[color:var(--brand-secondary)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-secondary)]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-[color:var(--text-primary)]">
                      Address{" "}
                      <span className="font-normal text-[color:var(--text-tertiary)]">
                        (optional but encouraged)
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={handleLocateMe}
                      disabled={locatingMe}
                      className="flex items-center gap-1 rounded-full bg-[color:var(--brand-secondary-bg)] px-2.5 py-1 text-xs font-medium text-[color:var(--brand-secondary)] transition hover:brightness-95 disabled:opacity-60 dark:hover:brightness-110"
                    >
                      {locatingMe ? (
                        <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-[color:var(--border-default)] border-t-[color:var(--brand-secondary)]" />
                      ) : (
                        <span>📍</span>
                      )}
                      {locatingMe ? "Locating…" : addFormLat ? "Re-locate" : "Use my location"}
                    </button>
                  </div>
                  <LocationPermissionBanner
                    message={addFormLocationBanner}
                    onDismiss={() => setAddFormLocationBanner(null)}
                  />
                  <input
                    type="text"
                    value={addFormAddress}
                    onChange={(e) => setAddFormAddress(e.target.value)}
                    placeholder="e.g. Via Roma 12"
                    className="w-full rounded-2xl border border-[color:var(--border-default)] bg-[color:var(--surface-elevated-alt)] px-3 py-2.5 text-sm text-[color:var(--text-primary)] focus:border-[color:var(--brand-secondary)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-secondary)]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-[color:var(--text-primary)]">
                    City
                  </label>
                  <input
                    type="text"
                    value={addFormCity}
                    onChange={(e) => setAddFormCity(e.target.value)}
                    placeholder="e.g. Amsterdam"
                    className="w-full rounded-2xl border border-[color:var(--border-default)] bg-[color:var(--surface-elevated-alt)] px-3 py-2.5 text-sm text-[color:var(--text-primary)] focus:border-[color:var(--brand-secondary)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-secondary)]"
                  />
                </div>
                <p className="rounded-2xl bg-[color:var(--surface-elevated-alt)] px-4 py-3 text-xs text-[color:var(--text-secondary)] ring-1 ring-[color:var(--border-default)]">
                  We&apos;ll review and verify this salon. It&apos;ll appear on the map after approval.
                </p>
                <button
                  type="button"
                  onClick={handleAddSalonSubmit}
                  disabled={!addFormName.trim() || addFormSubmitting}
                  className="w-full rounded-2xl bg-[color:var(--brand-secondary)] px-4 py-3 text-sm font-semibold text-[color:var(--text-inverse)] transition hover:brightness-110 disabled:opacity-50"
                >
                  {addFormSubmitting ? "Adding…" : "Add this salon"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Success toast */}
      {addToast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex justify-center">
          <div className="rounded-full bg-[color:var(--brand-secondary)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-inverse)] shadow-lg">
            Salon added! It will appear on the map after review.
          </div>
        </div>
      )}
    </div>
  );
}
