import { describe, expect, it } from "vitest";
import { inkFor } from "./ink";

describe("street map in the site's inks", () => {
  it("paints rivers, streets and names of Mapbox's styles", () => {
    expect(inkFor({ id: "water", type: "fill" }, "light")).toEqual([["fill-color", "#4A57B4"]]);
    expect(inkFor({ id: "road-street", type: "line" }, "dark")).toEqual([["line-color", "#2C3569"]]);
    expect(inkFor({ id: "settlement-subdivision-label", type: "symbol" }, "light")[0]).toEqual([
      "text-color",
      "#23309E",
    ]);
  });
  it("leaves alone what it does not know", () => {
    expect(inkFor({ id: "admin-0-boundary", type: "line" }, "light")).toEqual([]);
    expect(inkFor({ id: "water-shadow", type: "fill" }, "light")).toEqual([]);
    expect(inkFor({ id: "sky", type: "sky" }, "dark")).toEqual([]);
  });
});
