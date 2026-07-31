import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Route a just-signed-in user through the one-time username step when they've
 * never chosen a handle.
 *
 * The native Google/Apple flows never touch `app/auth/callback/route.ts`, so
 * the equivalent check has to happen client-side for them. Falls back to the
 * caller's destination on any error — a failed lookup should never block
 * sign-in.
 */
export async function usernameStepOr(
  supabase: SupabaseClient,
  next: string,
): Promise<string> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return next;

    const { data } = await supabase
      .from("profiles")
      .select("username_confirmed")
      .eq("id", user.id)
      .maybeSingle();

    if (data?.username_confirmed) return next;
    return `/welcome/username?next=${encodeURIComponent(next)}`;
  } catch {
    return next;
  }
}
