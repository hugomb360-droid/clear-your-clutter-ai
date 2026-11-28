import { describe, expect, it } from "vitest";
import { PAYMENTS_ENABLED } from "./payments-availability";

describe("payment availability", () => {
  it("allows customers to use online payment", () => {
    expect(PAYMENTS_ENABLED).toBe(true);
  });
});
