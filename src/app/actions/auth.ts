"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { passwordProblems } from "@/lib/auth/password";
import { checkRegistrationThrottle, checkSignInThrottle, clientAddress, throttleMessage } from "@/lib/auth/throttle";
import { registerUser, signIn, signOut } from "@/server/session";

export async function signInAction(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/app");

  // Throttle before any account lookup so a limited response looks identical
  // whether or not the address is registered.
  const address = clientAddress(await headers());
  const throttle = checkSignInThrottle(email, address);
  if (!throttle.allowed) {
    redirect(`/signin?error=${encodeURIComponent(throttleMessage(throttle.retryAfterSeconds))}&next=${encodeURIComponent(next)}`);
  }

  const result = await signIn(email, password);
  if (!result.ok) {
    redirect(`/signin?error=${encodeURIComponent(result.error ?? "Unable to sign in.")}&next=${encodeURIComponent(next)}`);
  }
  redirect(next.startsWith("/") ? next : "/app");
}

export async function registerAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("fullName") ?? "").trim();
  const countryCode = String(formData.get("countryCode") ?? "").trim();
  const acceptedTerms = formData.get("terms") === "on";

  const problems: string[] = [];
  if (!email.includes("@") || email.length < 5) problems.push("Enter a valid email address.");
  if (fullName.length < 2) problems.push("Enter your name.");
  problems.push(...passwordProblems(password));
  if (!acceptedTerms) problems.push("Accept the terms and privacy notice to continue.");

  if (problems.length > 0) {
    redirect(`/register?error=${encodeURIComponent(problems.join(" "))}`);
  }

  // Only a well-formed submission consumes a registration allowance, so a
  // mistyped password does not lock an address out.
  const address = clientAddress(await headers());
  const throttle = checkRegistrationThrottle(email, address);
  if (!throttle.allowed) {
    redirect(`/register?error=${encodeURIComponent(throttleMessage(throttle.retryAfterSeconds))}`);
  }

  const created = await registerUser({ email, password, fullName, countryCode, acceptedTerms });
  if (!created.ok) {
    redirect(`/register?error=${encodeURIComponent(created.error ?? "Unable to create account.")}`);
  }

  const session = await signIn(email, password);
  if (!session.ok) redirect("/signin");
  redirect("/app/onboarding");
}

export async function signOutAction() {
  await signOut();
  redirect("/");
}
