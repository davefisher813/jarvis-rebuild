// @vitest-environment jsdom
// 10/10 ITEM 29 (Astra): "Keep account data isolated in drafts ... Use two accounts ... Attempt cross-access through every channel.
// Zero leaks." A draft sat under one key for the whole phone and outlived a sign-out.
import { describe, it, expect, beforeEach } from "vitest";
import { clearUnownedDrafts, draftStore, setDraftOwner } from "./draftStore";
import { clearSignedOutData } from "../settings/clearLocalData";

beforeEach(() => { localStorage.clear(); setDraftOwner(null); });

describe("a draft belongs to the account that typed it", () => {
  it("the second account on the phone never reads the first one's draft, and the first finds theirs again", () => {
    const task = draftStore("jarvis.task.draft.v1");
    setDraftOwner("account-a");
    task.write("Call the lawyer about the custody papers");
    setDraftOwner(null);
    clearSignedOutData();

    setDraftOwner("account-b");
    expect(task.read()).toBe("");
    task.write("Buy milk");
    expect(task.read()).toBe("Buy milk");
    task.clear();
    expect(task.read()).toBe("");

    setDraftOwner("account-a");
    expect(task.read()).toBe("Call the lawyer about the custody papers");
  });

  it("a draft from before this is taken up by the account signed in on that phone, once, and by nobody after a sign-out", () => {
    localStorage.setItem("jarvis.capture.draft.v1", "old words");
    const capture = draftStore("jarvis.capture.draft.v1");
    setDraftOwner("account-a");
    expect(capture.read()).toBe("old words");
    expect(localStorage.getItem("jarvis.capture.draft.v1")).toBeNull();
    setDraftOwner("account-b");
    expect(capture.read()).toBe("");

    // One nobody took up: sign-out removes it, and one built at call time (a draft per project) goes with its family.
    localStorage.setItem("jarvis.capture.draft.v1", "left behind");
    draftStore("jarvis.project.note.draft.v1:p1");
    localStorage.setItem("jarvis.project.note.draft.v1:p2", "a note on another project");
    setDraftOwner(null);
    clearUnownedDrafts();
    expect(localStorage.getItem("jarvis.capture.draft.v1")).toBeNull();
    expect(localStorage.getItem("jarvis.project.note.draft.v1:p2")).toBeNull();
    setDraftOwner("account-b");
    expect(capture.read()).toBe("");
    // What an account already owns is not touched by another's sign-out.
    setDraftOwner("account-a");
    expect(capture.read()).toBe("old words");
  });

  it("with nobody signed in the plain key is used, as before", () => {
    const d = draftStore("jarvis.goal.draft.v1");
    d.write("words");
    expect(localStorage.getItem("jarvis.goal.draft.v1")).toBe("words");
  });
});
