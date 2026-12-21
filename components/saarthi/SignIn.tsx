"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteMe, logout, startOtp, verifyOtp } from "@/lib/saarthi/client";
import type { Me } from "@/lib/saarthi/types";

type Step = "closed" | "email" | "code" | "guardian_sent";
type AgeBand = "under18" | "18plus";

/**
 * Supabase decides how long the emailed code is (Email OTP Length), so the box
 * must not pin it. The service accepts 4-10 digits, so accept the same range
 * here: a shorter cap silently truncates a longer code and the login just fails.
 */
const CODE_MAX_LENGTH = 10;

/**
 * Sign in to save (§5, §10).
 *
 * A short numeric code, not a magic link: links break in Indian webmail and in-app
 * browsers. Under 18s cannot create an account for themselves - the guardian
 * verifies their own email and is the account holder (DPDP Act 2023). Until
 * then the student can still chat; nothing is saved.
 */
export function SignIn({
  me,
  onChanged,
}: {
  me: Me | null;
  onChanged: () => void;
}) {
  const [step, setStep] = useState<Step>("closed");
  const [email, setEmail] = useState("");
  const [ageBand, setAgeBand] = useState<AgeBand>("18plus");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const reset = () => {
    setStep("closed");
    setCode("");
    setMessage(null);
    setConfirmDelete(false);
  };

  const send = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { status, data } = await startOtp(
        ageBand === "under18" ? guardianEmail : email,
        ageBand,
        ageBand === "under18" ? guardianEmail : undefined,
      );
      if (data.status === "sent") {
        setStep("code");
        setMessage(
          ageBand === "under18"
            ? "We've sent a code to your parent or guardian."
            : "Check your email for your sign-in code.",
        );
      } else if (data.status === "guardian_required") {
        setStep("guardian_sent");
        setMessage(
          data.message ??
            "A parent or guardian has to verify their own email first.",
        );
      } else if (status === 429) {
        setMessage(
          data.message ?? "Too many attempts. Please try again in 15 minutes.",
        );
      } else {
        setMessage(data.message ?? "That didn't work. Check the address.");
      }
    } catch {
      setMessage("Couldn't reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { data } = await verifyOtp({
        email: ageBand === "under18" ? guardianEmail : email,
        code,
        ageBand,
        guardianEmail: ageBand === "under18" ? guardianEmail : undefined,
        guardianConsent: ageBand === "under18" ? guardianConsent : false,
      });
      if (data.status === "ok") {
        reset();
        onChanged();
      } else if (data.status === "invalid_code") {
        setMessage("That code isn't right. Check it and try again.");
      } else if (data.status === "locked") {
        setMessage("Too many wrong codes. Please try again in 15 minutes.");
      } else {
        setMessage("That didn't work. Please try again.");
      }
    } catch {
      setMessage("Couldn't reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await logout().catch(() => undefined);
    onChanged();
  };

  const removeEverything = async () => {
    setBusy(true);
    try {
      await deleteMe();
      reset();
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  if (me?.signed_in) {
    return (
      <div className="rounded-lg border border-navy/10 bg-white p-4 text-sm">
        <p className="text-navy">
          Signed in as <span className="font-medium">{me.email}</span>
        </p>
        <p className="mt-1 text-xs text-navy/55">
          Your plan is saved, and is deleted after 12 months without a sign-in.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={signOut}
            className="rounded-md border border-navy/20 px-2.5 py-1 text-xs text-navy hover:bg-cream"
          >
            Sign out
          </button>
          {confirmDelete ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={removeEverything}
                className="rounded-md bg-red-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50"
              >
                Yes, delete everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-navy/20 px-2.5 py-1 text-xs text-navy hover:bg-cream"
              >
                Keep my data
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="rounded-md border border-red-700/30 px-2.5 py-1 text-xs text-red-800 hover:bg-red-50"
            >
              Delete my data
            </button>
          )}
        </div>
        {confirmDelete ? (
          <p className="mt-2 text-xs text-navy/60">
            This removes your account, case file, plan and chat history. It
            cannot be undone.
          </p>
        ) : null}
      </div>
    );
  }

  if (step === "closed") {
    return (
      <div className="rounded-lg border border-navy/10 bg-white p-4">
        <p className="text-sm text-navy">Sign in to save your plan</p>
        <p className="mt-1 text-xs text-navy/55">
          Not required. Without it, your plan stays in this browser only.
        </p>
        <button
          type="button"
          onClick={() => setStep("email")}
          className="mt-3 rounded-md bg-navy px-3 py-1.5 text-sm font-medium text-white hover:bg-navy-700"
        >
          Sign in with email
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-navy/10 bg-white p-4">
      {step === "email" ? (
        <>
          <fieldset>
            <legend className="text-sm font-medium text-navy">
              How old is the student?
            </legend>
            <div className="mt-2 flex gap-2">
              {(
                [
                  ["18plus", "18 or over"],
                  ["under18", "Under 18"],
                ] as [AgeBand, string][]
              ).map(([value, text]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setAgeBand(value)}
                  className={`rounded-full border px-3 py-1 text-sm transition ${
                    ageBand === value
                      ? "border-gold bg-gold/15 text-navy"
                      : "border-navy/15 text-navy/70 hover:border-navy/35"
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
          </fieldset>

          {ageBand === "under18" ? (
            <div className="mt-3">
              <label
                htmlFor="saarthi-guardian-email"
                className="text-sm text-navy"
              >
                Parent or guardian&apos;s email
              </label>
              <input
                id="saarthi-guardian-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={guardianEmail}
                onChange={(event) => setGuardianEmail(event.target.value)}
                className="mt-1 w-full rounded-md border border-navy/15 px-2.5 py-1.5 text-sm text-navy focus:border-navy/40 focus:outline-none"
                placeholder="parent@example.com"
              />
              <p className="mt-1.5 text-xs text-navy/55">
                Under India&apos;s DPDP Act, a parent or guardian has to consent
                before we can save a student&apos;s details. They become the
                account holder and get a copy of the plan.
              </p>
              <label className="mt-2 flex items-start gap-2 text-xs text-navy/70">
                <input
                  type="checkbox"
                  checked={guardianConsent}
                  onChange={(event) => setGuardianConsent(event.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I am the parent or guardian and I consent to IAES saving this
                  student&apos;s case file.
                </span>
              </label>
            </div>
          ) : (
            <div className="mt-3">
              <label htmlFor="saarthi-email" className="text-sm text-navy">
                Your email
              </label>
              <input
                id="saarthi-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-md border border-navy/15 px-2.5 py-1.5 text-sm text-navy focus:border-navy/40 focus:outline-none"
                placeholder="you@example.com"
              />
            </div>
          )}

          <p className="mt-3 text-xs text-navy/55">
            By continuing you agree to our{" "}
            <Link href="/privacy" className="underline">
              privacy policy
            </Link>
            .
          </p>

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={
                busy ||
                (ageBand === "under18"
                  ? !guardianEmail.includes("@") || !guardianConsent
                  : !email.includes("@"))
              }
              onClick={send}
              className="rounded-md bg-navy px-3 py-1.5 text-sm font-medium text-white hover:bg-navy-700 disabled:opacity-50"
            >
              {busy ? "Sending..." : "Send code"}
            </button>
            <button
              type="button"
              onClick={reset}
              className="rounded-md border border-navy/20 px-3 py-1.5 text-sm text-navy hover:bg-cream"
            >
              Cancel
            </button>
          </div>
        </>
      ) : null}

      {step === "code" ? (
        <>
          <label htmlFor="saarthi-code" className="text-sm text-navy">
            Code from your email
          </label>
          <input
            id="saarthi-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_MAX_LENGTH}
            value={code}
            onChange={(event) =>
              setCode(event.target.value.replace(/\D/g, "").slice(0, CODE_MAX_LENGTH))
            }
            className="mt-1 w-44 rounded-md border border-navy/15 px-2.5 py-1.5 text-lg tracking-[0.3em] text-navy focus:border-navy/40 focus:outline-none"
            placeholder="000000"
          />
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy || code.length < 4}
              onClick={verify}
              className="rounded-md bg-navy px-3 py-1.5 text-sm font-medium text-white hover:bg-navy-700 disabled:opacity-50"
            >
              {busy ? "Checking..." : "Verify"}
            </button>
            <button
              type="button"
              onClick={reset}
              className="rounded-md border border-navy/20 px-3 py-1.5 text-sm text-navy hover:bg-cream"
            >
              Cancel
            </button>
          </div>
        </>
      ) : null}

      {step === "guardian_sent" ? (
        <button
          type="button"
          onClick={reset}
          className="mt-3 rounded-md border border-navy/20 px-3 py-1.5 text-sm text-navy hover:bg-cream"
        >
          Close
        </button>
      ) : null}

      {message ? (
        <p className="mt-3 text-sm text-navy/75">{message}</p>
      ) : null}
    </div>
  );
}
