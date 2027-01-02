import { PageHero } from "../core/CorePage";
import { useEffect, useState } from "react";
import tile from "../shared/haigen-tile.png";
import { Mail } from "../shared/icons";
import BackPill from "../shared/BackPill";
import { useAuth } from "../auth/AuthProvider";
import { CODE_WORDS, EMAIL_CODE, MIN_CODE, cleanCode, codeErrorOf, forgetSent, rememberSent, sentTo } from "../auth/emailCode";
import { appleErrorMessage, useProviderEnabled } from "../auth/providers";
import { passkeys as realPasskeys, passkeyWords, type Passkeys } from "../auth/passkeys";
import { dismissSplash } from "../shared/splash";
import TermsPage from "../settings/TermsPage";
import PrivacyPage from "../settings/PrivacyPage";

// Sign in. "Continue with Email" opens an email + password form (create account
// or sign in).
//
// SHELL-F-18 (2026-09-05): AuthProvider has carried signInWithApple and
// signInWithEmail (the magic link) since it was written, and no screen ever
// offered either one, so a reader of that file was told about two flows the
// app did not have and the domain spec's "Apple sign-in first" was a comment.
// Both are on this screen now. Each reports its own failure in the provider's
// own words, which is what a person needs when a provider is not switched on
// in the project yet: an honest refusal, not a button that does nothing.
export default function SignIn({ passkeys = realPasskeys }: { passkeys?: Passkeys } = {}) {
  const { signInWithPassword, signUpWithPassword, sendPasswordReset, signInWithApple, signInWithEmail, verifyEmailCode, backendConfigured } = useAuth();
  useEffect(() => { dismissSplash(); }, []);
  // Apple is offered only once the backend says it is switched on (auth/providers.ts).
  const appleOn = useProviderEnabled("apple");
  // A PASSKEY IS OFFERED ONLY ON THE SERVER'S OWN YES (his pick fine:49: "Passkey plus email fallback"; auth/passkeys.ts). On a phone
  // that can hold one the server is asked once; switched off, or no answer, and the button is not drawn: a dead button is worse than
  // none. Email is always under it. A phone that has signed in by passkey leads with it; a new phone leads with email, because a
  // person with no passkey yet who taps it first meets the phone's own empty sheet.
  const [passkeyOn, setPasskeyOn] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void passkeys.offered().then((a) => { if (live) setPasskeyOn(a === "on"); });
    return () => { live = false; };
  }, [passkeys]);
  const passkeyLeads = passkeyOn && passkeys.usedHere();
  const [view, setView] = useState<"choose" | "email">(() => (sentTo() ? "email" : "choose"));
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  // UP-LAUNCH-11 (2026-09-05), fork option B: the link is the way in, and the
  // password field is not on screen until somebody asks for it. Creating an
  // account still needs one, so signup opens with it showing.
  const [usePassword, setUsePassword] = useState(false);
  const [email, setEmail] = useState(() => sentTo() ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // S3-Q18 (2026-09-04): there was no Forgot Password anywhere, so a user
  // who mistyped or forgot their password was locked out for good. This is
  // the whole fix: send the reset email and say so, honestly, either way.
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  // SHELL-F-18: the two flows AuthProvider already had.
  const [appleBusy, setAppleBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkSent, setLinkSent] = useState(() => sentTo() !== null);
  // The code in that same email (auth/emailCode.ts).
  const [code, setCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  // Real Terms/Privacy Policy links (S3-Q18), shown right here since Sign In
  // renders before any signed-in navigation exists to route through.
  const [legal, setLegal] = useState<"terms" | "privacy" | null>(null);

  const submit = async () => {
    setError("");
    setResetSent(false);
    if (!email.trim() || password.length < 6) {
      setError("Email + password · 6 characters minimum");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") await signUpWithPassword(email.trim(), password);
      else await signInWithPassword(email.trim(), password);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong · Try again");
    } finally {
      setBusy(false);
    }
  };

  const continueWithApple = async () => {
    setError("");
    setAppleBusy(true);
    try {
      await signInWithApple();
    } catch (e) {
      // Supabase says "Unsupported provider" until Apple is enabled on the
      // project. That is true and useless to a tester, so it is said as what to
      // do instead; the button is not shown in that state anyway.
      setError(appleErrorMessage(e));
    } finally {
      setAppleBusy(false);
    }
  };

  const signInWithPasskey = async () => {
    if (passkeyBusy) return;
    setError("");
    setPasskeyBusy(true);
    const r = await passkeys.signIn();
    setPasskeyBusy(false);
    // Signed in: the session arrives through the provider and this screen goes by itself.
    if (r.ok) return;
    setError(passkeyWords(r.why, "signin"));
    if (r.why === "off") setPasskeyOn(false);
  };

  const emailMeALink = async () => {
    setError("");
    setResetSent(false);
    if (!email.trim()) {
      setError("Enter your email first, then tap Email Me a Link again");
      return;
    }
    setLinkBusy(true);
    try {
      await signInWithEmail(email.trim());
      setLinkSent(true);
      setCode("");
      rememberSent(email.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send that · Try again");
    } finally {
      setLinkBusy(false);
    }
  };

  const withCode = EMAIL_CODE.on && linkSent;
  const submitCode = async () => {
    setError("");
    if (code.length < MIN_CODE) { setError(CODE_WORDS.tooShort); return; }
    setCodeBusy(true);
    try {
      await verifyEmailCode(email.trim(), code);
      forgetSent();
    } catch (e) {
      setError(codeErrorOf(e));
    } finally {
      setCodeBusy(false);
    }
  };

  const forgotPassword = async () => {
    setError("");
    setResetSent(false);
    if (!email.trim()) {
      setError("Enter your email first, then tap Forgot Password again");
      return;
    }
    setResetBusy(true);
    try {
      await sendPasswordReset(email.trim());
      setResetSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send that · Try again");
    } finally {
      setResetBusy(false);
    }
  };

  // SHELL-F-26 (2026-09-05): from here the back button used to say "About",
  // a screen nobody signed out has ever seen.
  if (legal === "terms") return <TermsPage onBack={() => setLegal(null)} back="Sign In" />;
  if (legal === "privacy") return <PrivacyPage onBack={() => setLegal(null)} back="Sign In" />;

  if (view === "email") {
    return (
      <div className="screen signin">
        <div className="nav-bar">
          <BackPill label="Welcome" onClick={() => { setView("choose"); setError(""); setLinkSent(false); setCode(""); forgetSent(); }} />
          <div className="nav-title" />
        </div>
        <PageHero className="hero-under-bar" title={mode === "signup" ? "Create Account" : "Sign In"} lead="Your email is all it takes." />
        <div className="pad-x sheet-form">
          <div className="field">
            <div className="input-label">Email</div>
            <input className="input" type="email" autoComplete="email" placeholder="you@email.com" value={email} onChange={(e) => { setEmail(e.target.value); if (linkSent) { setLinkSent(false); setCode(""); forgetSent(); } }} />
          </div>
          {(mode === "signup" || usePassword) && (
            <div className="field">
              <div className="input-label">Password</div>
              <input className="input" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="At Least 6 Characters" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          )}
          {withCode && mode === "signin" && !usePassword && (
            <div className="field">
              <div className="input-label">Code</div>
              <input className="input" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" aria-label="Code From the Email" placeholder="From the Email"
                value={code} onChange={(e) => { setCode(cleanCode(e.target.value)); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter") void submitCode(); }} />
            </div>
          )}
          {error && <div className="input-error">{error}</div>}
          {resetSent && <div className="input-hint">Check your email for a reset link.</div>}
          {linkSent && !(withCode && error) && <div className="input-hint">{withCode ? "Check your email \u00b7 Type its code here, or open its link on this device" : "Check your email for a sign-in link \u00b7 Open it on this device"}</div>}
          {/* UP-LAUNCH-11: the link first. A 15 year old does not keep a
              password, a parent on a shared phone should not have to, and
              every password that exists is a password reset waiting to
              happen. The ones that already exist still work, one tap away. */}
          {mode === "signin" && !usePassword ? (
            <>
              {withCode && (
                <button className="btn btn-primary btn-block btn-lg" onClick={() => void submitCode()} disabled={codeBusy}>
                  {codeBusy ? "Signing In…" : "Sign In"}
                </button>
              )}
              <button className={"btn btn-block " + (withCode ? "btn-secondary" : "btn-primary btn-lg")} onClick={() => void emailMeALink()} disabled={linkBusy || codeBusy}>
                {linkBusy ? "Sending…" : withCode ? "Send Another Email" : "Email Me a Link"}
              </button>
              <button className="btn btn-secondary btn-block" onClick={() => { setUsePassword(true); setError(""); setLinkSent(false); forgetSent(); }}>
                Use a Password Instead
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-primary btn-block btn-lg" onClick={submit} disabled={busy}>
                {busy ? "Working…" : mode === "signup" ? "Create Account" : "Sign In"}
              </button>
              {mode === "signin" && (
                <button className="btn btn-secondary btn-block" onClick={() => void forgotPassword()} disabled={resetBusy || busy}>
                  {resetBusy ? "Sending…" : "Forgot Password?"}
                </button>
              )}
            </>
          )}
          <button className="btn btn-secondary btn-block" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(""); setResetSent(false); setLinkSent(false); forgetSent(); }}>
            {mode === "signup" ? "I Already Have an Account" : "Create a New Account"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen signin">
      <div className="signin-body">
        <div className="app-icon"><img src={tile} alt="" width={66} height={62} /></div>
        <h1 className="core-title">Welcome to HAiGEN</h1>
        <p className="core-lead">Your day, handled.</p>

        <div className="signin-actions">
          {/* Apple first, per the domain spec for this slice, but only when the
              backend has it switched on: a dead button sent a tester to a raw
              Supabase error page (Dave 2026-10-01). */}
          {passkeyLeads && (
            <button className="btn btn-lg btn-block btn-primary" onClick={() => void signInWithPasskey()} disabled={passkeyBusy}>
              {passkeyBusy ? "Opening…" : "Sign In With a Passkey"}
            </button>
          )}
          {appleOn && (
            <button className={"btn btn-lg btn-block " + (passkeyLeads ? "btn-secondary" : "btn-primary")} onClick={() => void continueWithApple()} disabled={appleBusy}>
              {appleBusy ? "Opening…" : "Continue with Apple"}
            </button>
          )}
          <button className={"btn btn-lg btn-block " + (appleOn || passkeyLeads ? "btn-secondary" : "btn-primary")} onClick={() => setView("email")}>
            <Mail size={20} /> Continue with Email
          </button>
          {passkeyOn && !passkeyLeads && (
            <button className="btn btn-lg btn-block btn-secondary" onClick={() => void signInWithPasskey()} disabled={passkeyBusy}>
              {passkeyBusy ? "Opening…" : "Sign In With a Passkey"}
            </button>
          )}
        </div>
        {/* UP-LAUNCH-10 (2026-09-05): Hide My Email hands the app a relay
            address, and a relay address does not match the one on an existing
            password account, so Apple would quietly create a SECOND HAiGEN
            account with none of the person's things in it. Nothing in the
            flow can detect that has happened, so it is said before it does. */}
        {appleOn && <p className="signin-tag">If you already have a HAiGEN account, continue with email so you keep it.</p>}
        {error && <div className="pad-x"><div className="input-error">{error}</div></div>}

        <p className="signin-legal">
          By continuing you agree to our{" "}
          <button type="button" className="legal-link" onClick={() => setLegal("terms")}>Terms</button> and{" "}
          <button type="button" className="legal-link" onClick={() => setLegal("privacy")}>Privacy Policy</button>.
        </p>

        {!backendConfigured && (
          <p className="signin-tag">
            Auth backend not set in this build. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable login.
          </p>
        )}
      </div>
    </div>
  );
}
