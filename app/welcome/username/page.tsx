import { createClient } from "@/src/lib/supabase/server";
import { redirect } from "next/navigation";
import { UsernameSetupForm } from "./UsernameSetupForm";

export const metadata = { title: "Choose your username — Gellog" };

/**
 * One-time username step for accounts that never picked one. OAuth sign-ups
 * land here before the feed: `handle_new_user` derives their username from the
 * email local part and copies the provider's real name into `display_name`,
 * neither of which the user ever agreed to publish.
 */
export default async function ChooseUsernamePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?next=/welcome/username");

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, display_name, username_confirmed")
    .eq("id", user.id)
    .maybeSingle();

  // Already chosen — never show this step twice.
  if (!profile || profile.username_confirmed) redirect(next || "/icecream/feed");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-4 py-12">
      <h1 className="font-serif text-2xl font-semibold text-[color:var(--text-primary)]">
        Pick your username
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[color:var(--text-secondary)]">
        This is how you appear to everyone on Gellog. We gave you a placeholder
        from your email — choose something you&apos;re happy to be public.
      </p>
      <UsernameSetupForm
        userId={user.id}
        initialUsername={profile.username ?? ""}
        displayName={profile.display_name}
        next={next || "/icecream/feed"}
      />
    </main>
  );
}
