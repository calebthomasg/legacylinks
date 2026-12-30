"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { AuthVerification } from "@/components/AuthVerification";
import { useVerifiedAuth } from "@/components/useVerifiedAuth";
import { createClient } from "@/utils/supabase/client";
import { getSafeReturnPath, withReturnPath } from "@/utils/auth/returnPath";

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function readReturnPath() {
  return getSafeReturnPath(new URLSearchParams(window.location.search).get("next"));
}

export default function LoginPage() {
  const supabase = createClient();
  const returnPath = useSyncExternalStore(subscribeToLocation, readReturnPath, () => null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const verification = useVerifiedAuth();
  const [openingAccount, setOpeningAccount] = useState(false);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (openingAccount) return;
    const result = await verification.submit((captchaToken) => supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    }));
    if (!result) return;

    setOpeningAccount(true);
    // Open the destination with the new session cookies in one request.
    let destination = "/dashboard";
    try {
      const url = new URL(returnPath ?? destination, window.location.origin);
      if (url.origin === window.location.origin) destination = url.href;
    } catch { /* Use the dashboard for a malformed return path. */ }
    window.location.replace(destination);
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center px-6 py-12">
      <Link
        href="/"
        className="absolute left-6 top-6 sm:left-10 sm:top-8"
        aria-label="LegacyLink home"
      >
        <Image
          src="/images/dashboard/legacylink-wordmark.svg"
          alt="LegacyLink"
          width={224}
          height={45}
          className="h-auto w-40 sm:w-48"
          priority
        />
      </Link>

      <section className="w-full max-w-md rounded-2xl border border-night-sky/10 bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold tracking-tight text-night-sky">
          Welcome back
        </h1>

        <p className="mt-3 text-sm leading-6 text-night-sky/70">
          Log in to continue building your family story.
        </p>

        <form onSubmit={handleLogin} className="mt-8 space-y-5">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-night-sky">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-2 w-full rounded-xl border border-night-sky/20 px-4 py-3 text-sm outline-none focus:border-night-sky"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="login-password" className="block text-sm font-medium text-night-sky">Password</label>
              <Link href="/forgot-password" className="text-sm font-semibold text-night-sky underline underline-offset-4">
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 w-full rounded-xl border border-night-sky/20 px-4 py-3 text-sm outline-none focus:border-night-sky"
              placeholder="Enter your password"
            />
          </div>

          <AuthVerification key={verification.attempt} onToken={verification.onToken} />

          {verification.message && (
            <p className="rounded-xl bg-coral/10 px-4 py-3 text-sm text-coral" role="alert">{verification.message}</p>
          )}

          <button type="submit" disabled={openingAccount || verification.busy || !verification.ready} className="button-primary w-full">
            {openingAccount ? "Opening your account…" : verification.busy ? "Logging in..." : "Log in"}
          </button>
        </form>

        <p className="mt-6 text-sm text-night-sky/70">
          Need an account?{" "}
          <Link href={withReturnPath("/signup", returnPath)} className="font-semibold text-night-sky">
            Create one
          </Link>
        </p>
      </section>
    </main>
  );
}
