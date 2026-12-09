import { describe, expect, it } from "vitest";
import { recommendationSchema } from "../routes/recommendations.js";

describe("recommendationSchema dietary", () => {
  it("ignores empty entries in array query values", () => {
    const result = recommendationSchema.parse({ dietary: ["vegan", ""] });
    expect(result.dietary).toEqual(["vegan"]);
  });

  it("trims array entries like comma-separated strings", () => {
    const result = recommendationSchema.parse({ dietary: [" gluten-free "] });
    expect(result.dietary).toEqual(["gluten-free"]);
  });

  it("still rejects invalid tags", () => {
    expect(() => recommendationSchema.parse({ dietary: ["vegan", "paleo"] })).toThrow();
  });
});
