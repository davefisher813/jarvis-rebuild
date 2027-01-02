// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import SignIn from "./SignIn";
import { EMAIL_CODE } from "../auth/emailCode";
import type { Passkeys } from "../auth/passkeys";

// S3-Q18 (2026-09-04): SignIn had no test file before this one. Three
// separate gaps closed here: no Forgot Password anywhere, and the Terms /
// Privacy links were href="#" (real screens now render in place, since Sign
// In has no signed-in navigation to route through yet).

const signInWithPassword = vi.fn();
const signUpWithPassword = vi.fn();
const sendPasswordReset = vi.fn();
const signInWithApple = vi.fn();
const signInWithEmail = vi.fn();
const verifyEmailCode = vi.fn();

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({
    signInWithPassword,
    signUpWithPassword,
    sendPasswordReset,
    signInWithApple,
    signInWithEmail,
    verifyEmailCode,
    backendConfigured: true,
  }),
}));

vi.mock("../shared/splash", () => ({ dismissSplash: () => {} }));

// Whether the backend has Apple switched on (auth/providers.ts). Tests flip it.
let appleEnabled = true;
vi.mock("../auth/providers", async (orig) => ({
  ...(await orig<typeof import("../auth/providers")>()),
  useProviderEnabled: () => appleEnabled,
}));

beforeEach(() => {
  appleEnabled = true;
  signInWithPassword.mockReset();
  signUpWithPassword.mockReset();
  sendPasswordReset.mockReset();
  signInWithApple.mockReset().mockResolvedValue(undefined);
  signInWithEmail.mockReset().mockResolvedValue(undefined);
  verifyEmailCode.mockReset().mockResolvedValue(undefined);
  localStorage.clear();
});

function openEmailSignIn() {
  render(<SignIn />);
  fireEvent.click(screen.getByText("Continue with Email"));
}

describe("SignIn legal links", () => {
  it("Terms opens the real Terms of Service screen, and Back returns to Sign In", () => {
    render(<SignIn />);
    fireEvent.click(screen.getByText("Terms"));
    expect(screen.getAllByText("Terms of Service").length).toBeGreaterThan(0);
    // SHELL-F-19 (2026-09-05): the numbered template sections were replaced
    // by the reviewed Terms published at public/terms.html.
    expect(screen.getByText("Acceptable Use")).toBeInTheDocument();
    // SHELL-F-26 (2026-09-05): the back button used to say "About", a screen
    // nobody who is signing in has ever seen.
    fireEvent.click(screen.getByText("Sign In"));
    expect(screen.getByText("Welcome to HAiGEN")).toBeInTheDocument();
  });

  it("Privacy Policy opens the real Privacy Policy screen", () => {
    render(<SignIn />);
    fireEvent.click(screen.getByText("Privacy Policy"));
    expect(screen.getByText("What We Collect")).toBeInTheDocument();
    expect(screen.getByText(/erases your entire account/)).toBeInTheDocument();
  });
});

// UP-LAUNCH-11 (2026-09-05), fork B: the link is the primary way in and the
// password is one tap behind "Use a Password Instead", so the password
// flows are reached from there now.
const usePassword = () => { openEmailSignIn(); fireEvent.click(screen.getByText("Use a Password Instead")); };

describe("SignIn Forgot Password", () => {
  it("appears with the password, and never on the create-account form", () => {
    openEmailSignIn();
    // Not until a password is asked for: there is nothing to forget yet.
    expect(screen.queryByText("Forgot Password?")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Use a Password Instead"));
    expect(screen.getByText("Forgot Password?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Create a New Account"));
    expect(screen.queryByText("Forgot Password?")).not.toBeInTheDocument();
  });

  it("without an email typed, asks for one instead of calling anything", () => {
    usePassword();
    fireEvent.click(screen.getByText("Forgot Password?"));
    expect(screen.getByText(/Enter your email first/)).toBeInTheDocument();
    expect(sendPasswordReset).not.toHaveBeenCalled();
  });

  it("with an email typed, sends the reset and says so honestly", async () => {
    sendPasswordReset.mockResolvedValue(undefined);
    usePassword();
    fireEvent.change(screen.getByPlaceholderText("you@email.com"), { target: { value: "dave@example.com" } });
    fireEvent.click(screen.getByText("Forgot Password?"));
    await waitFor(() => expect(sendPasswordReset).toHaveBeenCalledWith("dave@example.com"));
    await screen.findByText("Check your email for a reset link.");
  });

  it("a failure surfaces as a real message, not a silent no-op", async () => {
    sendPasswordReset.mockRejectedValue(new Error("rate limited, try later"));
    usePassword();
    fireEvent.change(screen.getByPlaceholderText("you@email.com"), { target: { value: "dave@example.com" } });
    fireEvent.click(screen.getByText("Forgot Password?"));
    await screen.findByText("rate limited, try later");
  });
});

// SHELL-F-18 (2026-09-05): AuthProvider has carried signInWithApple and
// signInWithEmail since it was written and no screen offered either, so a
// reader of that file was told about two flows the app did not have.
describe("SignIn: Apple and the magic link", () => {
  it("offers Apple first, and taps it", async () => {
    render(<SignIn />);
    const apple = screen.getByText("Continue with Apple");
    expect(apple).toBeInTheDocument();
    fireEvent.click(apple);
    await waitFor(() => expect(signInWithApple).toHaveBeenCalledTimes(1));
  });

  // DEMO WEEK (Dave 2026-10-01): a tester tapped Continue with Apple and landed on
  // {"code":400,"error_code":"validation_failed","msg":"Unsupported provider:
  // provider is not enabled"}. Apple needs Dave's Apple Developer credentials in the
  // Supabase dashboard, so until then the button is not offered at all, and if the
  // call ever fails that way the person is told what to do, not the raw error.
  it("never shows the raw backend error when the provider is not switched on", async () => {
    signInWithApple.mockRejectedValue(new Error("Unsupported provider: provider is not enabled"));
    render(<SignIn />);
    fireEvent.click(screen.getByText("Continue with Apple"));
    await waitFor(() => expect(screen.getByText("Apple sign-in is not switched on yet · Use email instead")).toBeInTheDocument());
    expect(screen.queryByText(/Unsupported provider|provider is not enabled|validation_failed/)).toBeNull();
  });

  it("does not offer Apple at all until the backend has it switched on", () => {
    appleEnabled = false;
    render(<SignIn />);
    expect(screen.queryByText("Continue with Apple")).toBeNull();
    expect(screen.queryByText(/If you already have a HAiGEN account, continue with email/)).toBeNull();
    // Email is the way in, and it leads.
    const email = screen.getByText("Continue with Email").closest("button")!;
    expect(email).toBeInTheDocument();
    expect(email.className).toContain("btn-primary");
    fireEvent.click(email);
    expect(screen.getByPlaceholderText("you@email.com")).toBeInTheDocument();
  });

  it("offers Apple again, first, the moment it is switched on", () => {
    render(<SignIn />);
    const apple = screen.getByText("Continue with Apple").closest("button")!;
    expect(apple.className).toContain("btn-primary");
    expect(screen.getByText("Continue with Email").closest("button")!.className).toContain("btn-secondary");
  });

  it("emails a sign-in link to the address in the field, and says so", async () => {
    openEmailSignIn();
    fireEvent.change(screen.getByPlaceholderText("you@email.com"), { target: { value: "dave@example.com" } });
    fireEvent.click(screen.getByText("Email Me a Link"));
    await waitFor(() => expect(signInWithEmail).toHaveBeenCalledWith("dave@example.com"));
    expect(screen.getByText(/Check your email · Type its code here, or open its link/)).toBeInTheDocument();
  });

  it("asks for the address before sending, instead of sending nothing", () => {
    openEmailSignIn();
    fireEvent.click(screen.getByText("Email Me a Link"));
    expect(signInWithEmail).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter your email first/)).toBeInTheDocument();
  });

  // Creating an account is a password flow; a link is for getting back in.
  it("does not offer the link on the create-account form", () => {
    openEmailSignIn();
    fireEvent.click(screen.getByText("Create a New Account"));
    expect(screen.queryByText("Email Me a Link")).not.toBeInTheDocument();
  });

  // UP-LAUNCH-11: the shape of the choice, which is the whole of fork B.
  it("leads with the link and keeps the password one tap away", () => {
    openEmailSignIn();
    // No password field until it is asked for: nothing to type, nothing to
    // forget, nothing for a password manager to fight over.
    expect(screen.queryByPlaceholderText("At Least 6 Characters")).not.toBeInTheDocument();
    expect(screen.getByText("Email Me a Link")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Use a Password Instead"));
    expect(screen.getByPlaceholderText("At Least 6 Characters")).toBeInTheDocument();
    expect(screen.getByText("Sign In", { selector: "button" })).toBeInTheDocument();
  });
});

// SIGNING IN WITH THE CODE FROM THE EMAIL (Dave, 25 December 2026: "Set it up"). The link opens in Safari, which cannot sign in the app on
// his Home Screen; the code can.
// The switch is on since Alfred reported the line in the sign-in email (1 January 2027). Turning it off gives back the page as it was.
it("with the code switched off, sending the email leaves the page as it was", async () => {
  expect(EMAIL_CODE.on).toBe(true);
  EMAIL_CODE.on = false;
  try {
    openEmailSignIn();
    fireEvent.change(screen.getByPlaceholderText("you@email.com"), { target: { value: "dave@example.com" } });
    fireEvent.click(screen.getByText("Email Me a Link"));
    await screen.findByText(/Check your email for a sign-in link/);
    expect(screen.queryByLabelText("Code From the Email")).toBeNull();
    expect(screen.getByText("Email Me a Link")).toBeInTheDocument();
    expect(localStorage.getItem("jarvis.signin.sent.v1")).toBeNull();
  } finally { EMAIL_CODE.on = true; }
});

describe("the code from the email", () => {
  const box = () => screen.getByLabelText("Code From the Email") as HTMLInputElement;
  async function sent() {
    openEmailSignIn();
    fireEvent.change(screen.getByPlaceholderText("you@email.com"), { target: { value: " dave@example.com " } });
    expect(screen.queryByLabelText("Code From the Email")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Email Me a Link"));
    await waitFor(() => expect(box()).toBeInTheDocument());
  }
  const signIn = () => fireEvent.click(screen.getByText("Sign In", { selector: "button" }));

  it("signs in with it, spaces and all, for the address the email went to", async () => {
    await sent();
    expect(box()).toHaveAttribute("autocomplete", "one-time-code");
    expect(box()).toHaveAttribute("inputmode", "numeric");
    fireEvent.change(box(), { target: { value: "123 456" } });
    signIn();
    await waitFor(() => expect(verifyEmailCode).toHaveBeenCalledWith("dave@example.com", "123456"));
  });

  it("half a code is asked for again, and nothing is sent", async () => {
    await sent();
    fireEvent.change(box(), { target: { value: "123" } });
    signIn();
    expect(screen.getByText("Type the whole code from the email")).toBeInTheDocument();
    expect(verifyEmailCode).not.toHaveBeenCalled();
  });

  it("a wrong or old code, too many tries and no signal are each said plainly, and the code stays typed", async () => {
    await sent();
    const cases: [unknown, RegExp][] = [
      [Object.assign(new Error("Token has expired or is invalid"), { status: 403, code: "otp_expired" }), /That code didn't work/],
      [Object.assign(new Error("Request rate limit reached"), { status: 429 }), /Too many tries/],
      [new TypeError("Load failed"), /Couldn't reach HAiGEN/],
    ];
    for (const [e, words] of cases) {
      verifyEmailCode.mockRejectedValueOnce(e);
      fireEvent.change(box(), { target: { value: "123456" } });
      signIn();
      expect(await screen.findByText(words)).toBeInTheDocument();
      expect(box().value).toBe("123456");
    }
  });

  it("another email that fails to send leaves the first one's code box open", async () => {
    await sent();
    signInWithEmail.mockRejectedValueOnce(new Error("For security purposes, wait 40 seconds"));
    fireEvent.click(screen.getByText("Send Another Email"));
    expect(await screen.findByText(/wait 40 seconds/)).toBeInTheDocument();
    expect(box()).toBeInTheDocument();
  });

  it("the phone closing the app while he reads his mail brings him back to the box, for an hour", async () => {
    await sent();
    cleanup();
    render(<SignIn />);
    expect(box()).toBeInTheDocument();
    expect(screen.getByPlaceholderText("you@email.com")).toHaveValue("dave@example.com");
    cleanup();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61 * 60 * 1000);
    render(<SignIn />);
    expect(screen.getByText("Welcome to HAiGEN")).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("another address puts the box away, because the code was not sent there", async () => {
    await sent();
    fireEvent.change(screen.getByPlaceholderText("you@email.com"), { target: { value: "other@example.com" } });
    expect(screen.queryByLabelText("Code From the Email")).not.toBeInTheDocument();
    expect(screen.getByText("Email Me a Link")).toBeInTheDocument();
  });
});

// PASSKEYS (his pick fine:49: "Passkey plus email fallback"). The button is drawn only on the sign-in server's own yes, and email is
// always there beside it.
describe("Sign In With a Passkey", () => {
  function keys(over: Partial<Record<keyof Passkeys, unknown>> = {}) {
    const k = {
      can: vi.fn(() => true), usedHere: vi.fn(() => false), offered: vi.fn(async () => "on"),
      signIn: vi.fn(async () => ({ ok: true })), list: vi.fn(), add: vi.fn(), remove: vi.fn(), ...over,
    };
    return k as unknown as Passkeys & typeof k;
  }

  it("is not drawn when the server has passkeys switched off, or gave no answer", async () => {
    appleEnabled = false;
    for (const answer of ["off", "unknown"]) {
      const k = keys({ offered: vi.fn(async () => answer) });
      const { unmount } = render(<SignIn passkeys={k} />);
      await waitFor(() => expect(k.offered).toHaveBeenCalled());
      expect(screen.queryByText("Sign In With a Passkey")).toBeNull();
      expect(screen.getByText("Continue with Email").closest("button")).toHaveClass("btn-primary");
      unmount();
    }
  });

  it("on a new phone it stands under email, which stays the filled button", async () => {
    appleEnabled = false;
    render(<SignIn passkeys={keys()} />);
    const b = (await screen.findByText("Sign In With a Passkey")).closest("button")!;
    expect(b).toHaveClass("btn-secondary");
    expect(screen.getByText("Continue with Email").closest("button")).toHaveClass("btn-primary");
    const all = screen.getAllByRole("button").map((x) => x.textContent?.trim());
    expect(all.indexOf("Continue with Email")).toBeLessThan(all.indexOf("Sign In With a Passkey"));
  });

  it("on a phone that has signed in by passkey it leads and is the one filled button, with email still under it", async () => {
    render(<SignIn passkeys={keys({ usedHere: vi.fn(() => true) })} />);
    const b = (await screen.findByText("Sign In With a Passkey")).closest("button")!;
    expect(b).toHaveClass("btn-primary");
    expect(screen.getByText("Continue with Apple").closest("button")).toHaveClass("btn-secondary");
    expect(screen.getByText("Continue with Email").closest("button")).toHaveClass("btn-secondary");
    expect(document.querySelectorAll(".signin-actions .btn-primary")).toHaveLength(1);
    expect(screen.getAllByRole("button")[0]).toBe(b);
  });

  it("a tap signs in and says nothing: the session arrives by itself", async () => {
    const k = keys();
    render(<SignIn passkeys={k} />);
    fireEvent.click(await screen.findByText("Sign In With a Passkey"));
    await waitFor(() => expect(k.signIn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText("Sign In With a Passkey").closest("button")).not.toBeDisabled());
    expect(document.querySelector(".input-error")).toBeNull();
  });

  it("no passkey used says so and points at email, and the button stays", async () => {
    render(<SignIn passkeys={keys({ signIn: vi.fn(async () => ({ ok: false, why: "cancelled" })) })} />);
    fireEvent.click(await screen.findByText("Sign In With a Passkey"));
    expect(await screen.findByText("No Passkey Was Used \u00b7 Try Again or Continue With Email")).toBeInTheDocument();
    expect(screen.getByText("Sign In With a Passkey")).toBeInTheDocument();
    expect(screen.getByText("Continue with Email")).toBeInTheDocument();
  });

  it("a server that switched passkeys off takes the button away and says to use email", async () => {
    render(<SignIn passkeys={keys({ signIn: vi.fn(async () => ({ ok: false, why: "off" })) })} />);
    fireEvent.click(await screen.findByText("Sign In With a Passkey"));
    expect(await screen.findByText("Passkeys Are Not Switched On Yet \u00b7 Continue With Email")).toBeInTheDocument();
    expect(screen.queryByText("Sign In With a Passkey")).toBeNull();
  });
});
