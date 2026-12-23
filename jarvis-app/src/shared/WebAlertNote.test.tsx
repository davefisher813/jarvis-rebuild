// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import WebAlertNote, { WEB_ALERT_NOTE } from "./WebAlertNote";

describe("an alert this device cannot ring", () => {
  it("says so beside the time he picked, and says nothing when there is no time", () => {
    expect(render(<WebAlertNote />).container.textContent).toBe(WEB_ALERT_NOTE);
    expect(render(<WebAlertNote when={false} />).container.textContent).toBe("");
  });
});
