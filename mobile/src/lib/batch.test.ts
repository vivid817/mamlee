import { describe, expect, it } from "vitest";
import { runSequential } from "./batch";

const items = ["a", "b", "c"].map((id) => ({ id, title: id.toUpperCase() }));
const err = (status: number, message = "x") => Object.assign(new Error(message), { status });

describe("runSequential", () => {
  it("runs in order and reports progress", async () => {
    const seen: string[] = [];
    const progress: number[] = [];
    const r = await runSequential(items, async (i) => { seen.push(i.id); }, (c) => progress.push(c));
    expect(seen).toEqual(["a", "b", "c"]);
    expect(progress).toEqual([0, 1, 2, 3]);
    expect(r).toEqual({ done: 3, failed: [], stoppedEarly: false });
  });
  it("continues past a single refusal", async () => {
    const r = await runSequential(items, async (i) => { if (i.id === "b") throw err(502, "refused"); });
    expect(r.done).toBe(2);
    expect(r.failed).toEqual([{ id: "b", title: "B", error: "refused" }]);
    expect(r.stoppedEarly).toBe(false);
  });
  it("stops when the service is unavailable", async () => {
    let calls = 0;
    const r = await runSequential(items, async () => { calls++; throw err(503, "not configured"); });
    expect(calls).toBe(1);
    expect(r.stoppedEarly).toBe(true);
  });
});
