import { isAuthRetryableFetchError, type AuthError } from "@supabase/supabase-js";

export function isTemporarySessionError(error: AuthError | null) {
  return isAuthRetryableFetchError(error) || error?.status === 429 || (error?.status ?? 0) >= 500;
}

export function SessionRetry({ href }: { href: "/dashboard" | "/journal" | "/family-chat" }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-6">
      <h1 className="text-2xl font-bold text-night-sky">We couldn’t check your session</h1>
      <p>LegacyLink is taking longer than usual to respond. Try opening this page again.</p>
      <form action={href} method="get"><button className="button-primary">Try again</button></form>
    </main>
  );
}
