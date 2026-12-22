import { expect, it } from "vitest";
import { CITIES } from "@/lib/domain/arena/grid";
import { RECIPE_IDS } from "./cities";

it("has a scene drawn for every city on the map", () => {
  expect([...RECIPE_IDS].sort()).toEqual(CITIES.map((c) => c.id).sort());
});
