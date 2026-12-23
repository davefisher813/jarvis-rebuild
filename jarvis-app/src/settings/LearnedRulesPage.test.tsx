// @vitest-environment jsdom
import { useEffect } from "react";
import { describe, it, expect } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useCategories, useRules } from "../data/NotesProvider";
import LearnedRulesPage from "./LearnedRulesPage";

// B4 (2026-09-04): "What JARVIS Learned" used to render r.data.from/to
// verbatim, so a capture.category rule read "Elite Squad means c1" instead
// of the category's real name. Seed a category and a rule pointing at its
// raw id (exactly what QuickCapture.tsx's recordCorrection call stores),
// let the seed settle, then mount the page and confirm it shows the name.

function Seed({ onDone }: { onDone: () => void }) {
  const cats = useCategories();
  const rules = useRules();
  useEffect(() => {
    void (async () => {
      const catId = await cats.create("Elite Squad", "blue");
      await rules.restore({
        kind: "alias",
        scope: "capture.category",
        from: "Elite Squad",
        to: catId!,
        evidence: ['"Practice at 6" moved to Elite Squad'],
        createdAt: new Date().toISOString(),
      });
      onDone();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

describe("LearnedRulesPage resolves category ids to names", () => {
  it('shows "Elite Squad Means Elite Squad", never the raw category id', async () => {
    let seeded = false;
    const { rerender } = render(
      <NotesProvider userId="u-rules">
        <Seed onDone={() => { seeded = true; }} />
      </NotesProvider>,
    );
    await waitFor(() => expect(seeded).toBe(true));

    rerender(
      <NotesProvider userId="u-rules">
        <Seed onDone={() => {}} />
        <LearnedRulesPage onBack={() => {}} />
      </NotesProvider>,
    );
    await waitFor(() => expect(screen.getByText("Elite Squad Means Elite Squad")).toBeInTheDocument());
    // M2: the section says where the rule applies.
    expect(screen.getByText("When You Capture")).toBeInTheDocument();
  });

  it("one learned ninety days ago waits under Keep or Forget, and Keep puts it back to work (M3)", async () => {
    let svc!: ReturnType<typeof useRules>;
    const Grab = () => { svc = useRules(); return null; };
    const { rerender } = render(<NotesProvider userId="u-rules-old"><Grab /></NotesProvider>);
    await svc.restore({ kind: "alias", scope: "capture.category", from: "dentist", to: "Health", evidence: ["a", "b"], createdAt: new Date(Date.now() - 91 * 86_400_000).toISOString() });
    rerender(<NotesProvider userId="u-rules-old"><Grab /><LearnedRulesPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Keep or Forget");
    expect(await svc.resolve("capture.category", "dentist")).toBeNull();
    fireEvent.click(screen.getByText("Dentist Means Health"));
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    await waitFor(() => expect(screen.queryByText("Keep or Forget")).toBeNull());
    expect(await svc.resolve("capture.category", "dentist")).not.toBeNull();
  });
});
