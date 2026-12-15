import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { requestCode } from "../api/client";
import { useAuth } from "./AuthContext";

export function LoadingScreen() {
  /** Shared initial state shown until GET /me resolves. */
  return (
    <main
      className="grid min-h-screen place-items-center px-4"
      role="status"
      aria-label="Loading"
    >
      <p className="text-sm font-medium text-secondary">
        Loading your account…
      </p>
    </main>
  );
}

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Mirror the server's resend cooldown so the user gets immediate feedback.
    if (secondsRemaining <= 0) return;
    const timer = window.setTimeout(
      () => setSecondsRemaining((remaining) => remaining - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [secondsRemaining]);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    /** Request a code and always show the same confirmation wording. */
    event.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await requestCode(trimmedEmail);
      setStep("code");
      setCode("");
      setSecondsRemaining(60);
      setNotice("If this email has an account, a code was sent.");
    } catch {
      setError("We could not send a code right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    /** Validate the six-digit input before exchanging it for an authenticated session. */
    event.preventDefault();
    if (!/^[0-9]{6}$/.test(code)) {
      setError("Enter the 6-digit code.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await signIn(email.trim().toLowerCase(), code);
      navigate("/", { replace: true });
    } catch {
      setError(
        "That code is invalid or expired. Check it or request a new code.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function resendCode() {
    /** Re-request a code only after the visible cooldown has elapsed. */
    setError("");
    setSubmitting(true);
    try {
      await requestCode(email.trim().toLowerCase());
      setSecondsRemaining(60);
      setNotice("If this email has an account, a code was sent.");
    } catch {
      setError("We could not send a code right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-4 py-8">
      <section className="w-full max-w-md rounded-2xl border border-default bg-surface p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">
          CourierTrack
        </p>
        <h1 className="mt-3 text-2xl font-semibold text-primary">Sign in</h1>
        <p className="mt-2 text-sm text-secondary">
          Use your work email to receive a secure sign-in code.
        </p>

        {step === "email" ? (
          <form
            noValidate
            className="mt-6 space-y-4"
            onSubmit={(event) => void sendCode(event)}
          >
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-primary"
                htmlFor="email"
              >
                Email
              </label>
              <input
                autoComplete="email"
                className="w-full rounded-lg border border-default bg-surface px-3 py-2.5 text-base text-primary outline-none focus:border-brand"
                id="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </div>
            <button
              className="w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              Send code
            </button>
          </form>
        ) : (
          <form
            noValidate
            className="mt-6 space-y-4"
            onSubmit={(event) => void verify(event)}
          >
            <p className="break-all text-sm text-secondary">
              Enter the 6-digit code sent to {email}.
            </p>
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-primary"
                htmlFor="code"
              >
                6-digit code
              </label>
              <input
                autoComplete="one-time-code"
                className="w-full rounded-lg border border-default bg-surface px-3 py-2.5 text-base tracking-[0.3em] text-primary outline-none focus:border-brand"
                id="code"
                inputMode="numeric"
                maxLength={6}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                pattern="[0-9]{6}"
                required
                value={code}
              />
            </div>
            <button
              className="w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              Verify
            </button>
            <button
              className="w-full rounded-lg border border-default px-4 py-2.5 font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-60"
              disabled={submitting || secondsRemaining > 0}
              onClick={() => void resendCode()}
              type="button"
            >
              {secondsRemaining > 0
                ? `Resend code in ${secondsRemaining}s`
                : "Resend code"}
            </button>
          </form>
        )}

        {notice && (
          <p className="mt-4 text-sm text-secondary" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="mt-4 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
