import { describe, expect, it } from "vitest";
import type { PlanItem } from "../api/types";
import { countdownLabel, daysUntil, fromDateString, groupByCourse, toDateString } from "./plans";

const today = new Date(2026, 11, 21, 23, 30); // 21 Dec 2026, 11:30 pm local

describe("dates", () => {
  it("round-trips local dates without a UTC shift", () => {
    expect(toDateString(today)).toBe("2026-12-21");
    expect(toDateString(fromDateString("2026-12-25"))).toBe("2026-12-25");
  });
  it("counts days to the occasion", () => {
    expect(daysUntil("2026-12-25", today)).toBe(4);
    expect(daysUntil("2026-12-21", today)).toBe(0);
    expect(daysUntil("2026-12-20", today)).toBe(-1);
    expect(daysUntil("2027-01-01", today)).toBe(11);
  });
  it("labels the countdown", () => {
    expect(countdownLabel("2026-12-25", today)).toBe("In 4 days");
    expect(countdownLabel("2026-12-22", today)).toBe("Tomorrow");
    expect(countdownLabel("2026-12-21", today)).toBe("Today");
    expect(countdownLabel("2026-12-11", today)).toBe("10 days ago");
    expect(countdownLabel(null, today)).toBeNull();
  });
});

describe("groupByCourse", () => {
  const item = (id: string, course: PlanItem["course"]): PlanItem => ({
    id, course, recipe: { id, title: id, servings: 2, timeMinutes: null, coverPhotoUrl: null },
  });
  it("orders courses like a menu and skips empty ones", () => {
    const g = groupByCourse([item("pudding", "dessert"), item("turkey", "main"), item("soup", "starter"), item("ham", "main")]);
    expect(g.map((x) => x.label)).toEqual(["Starter", "Main", "Dessert"]);
    expect(g[1].items.map((i) => i.id)).toEqual(["turkey", "ham"]);
  });
});
