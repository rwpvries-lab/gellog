"use client";

import { createClient } from "@/src/lib/supabase/client";
import { sanitizeUsername, validateUsername } from "@/src/lib/username";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Availability = "idle" | "checking" | "available" | "taken";

export function UsernameSetupForm({
  userId,
  initialUsername,
  displayName,
  next,
}: {
  userId: string;
  initialUsername: string;
  displayName: string | null;
  next: string;
}) {
  const router = useRouter();
  const [username, setUsername] = useState(() => sanitizeUsername(initialUsername));
  // Real names arrive from the OAuth provider; default to dropping it rather
  // than publishing it to the feed without the user ever opting in.
  const [keepDisplayName, setKeepDisplayName] = useState(false);
  const [availability, setAvailability] = useState<Availability>("idle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formatError = validateUsername(username);
  const unchanged = username === sanitizeUsername(initialUsername);

  useEffect(() => {
    if (formatError) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const { data } = await createClient()
          .from("profiles")
          .select("id")
          .eq("username", username)
          .maybeSingle();
        if (cancelled) return;
        // The user's own current handle isn't a collision.
        setAvailability(!data || data.id === userId ? "available" : "taken");
      })();
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, formatError, userId]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (formatError || availability === "taken") return;
    setSaving(true);
    setError(null);

    const { error: updateError } = await createClient()
      .from("profiles")
      .update({
        username,
        username_confirmed: true,
        ...(keepDisplayName ? {} : { display_name: null }),
      })
      .eq("id", userId);

    if (updateError) {
      // The unique constraint is the real arbiter — the check above can race.
      setError(
        updateError.code === "23505"
          ? "That username was just taken. Try another one."
          : "We couldn't save that. Please try again.",
      );
      setSaving(false);
      return;
    }

    router.push(next);
    router.refresh();
  }

  const hint = formatError
    ? formatError
    : availability === "taken"
      ? "That username is already taken."
      : availability === "available" && !unchanged
        ? "That one's free."
        : null;

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
      <div>
        <label
          htmlFor="username"
          className="mb-1 block text-sm font-medium text-[color:var(--text-primary)]"
        >
          Username
        </label>
        <div className="flex items-center gap-1">
          <span className="text-base text-[color:var(--text-tertiary)]">@</span>
          <input
            id="username"
            value={username}
            onChange={(e) => {
              setUsername(sanitizeUsername(e.target.value));
              // Set here rather than in the effect: the stale "available" tick
              // must clear the moment the field changes, not a render later.
              setAvailability("checking");
            }}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            required
            className="w-full rounded-lg border border-[color:var(--border-default)] bg-[color:var(--background-primary)] px-3 py-2 text-[color:var(--text-primary)] focus:border-[color:var(--border-focus)] focus:outline-none focus:ring-1 focus:ring-[color:var(--border-focus)]"
          />
        </div>
        {hint ? (
          <p
            className={`mt-1 text-sm ${
              formatError || availability === "taken"
                ? "text-[color:var(--text-secondary)]"
                : "text-[color:var(--brand-secondary)]"
            }`}
          >
            {hint}
          </p>
        ) : null}
      </div>

      {displayName ? (
        <label className="flex items-start gap-2 text-sm text-[color:var(--text-secondary)]">
          <input
            type="checkbox"
            checked={keepDisplayName}
            onChange={(e) => setKeepDisplayName(e.target.checked)}
            className="mt-0.5 accent-[color:var(--brand-primary)]"
          />
          <span>
            Also show my name{" "}
            <span className="font-medium text-[color:var(--text-primary)]">
              {displayName}
            </span>{" "}
            on my profile. It came from the account you signed in with, and stays
            hidden unless you tick this.
          </span>
        </label>
      ) : null}

      {error ? (
        <p className="text-sm text-[color:var(--text-primary)]">{error}</p>
      ) : null}

      <button
        type="submit"
        disabled={saving || Boolean(formatError) || availability === "taken"}
        className="pressable flex h-11 w-full items-center justify-center rounded-lg bg-[color:var(--brand-primary)] font-medium text-[color:var(--text-inverse)] transition-colors hover:bg-[color:var(--brand-primary-hover)] disabled:opacity-50"
      >
        {saving ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}
