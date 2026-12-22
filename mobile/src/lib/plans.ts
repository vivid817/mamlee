import { COURSES, type Course, type PlanItem } from "../api/types";

/** Local calendar date as "YYYY-MM-DD" (not UTC, so late-evening picks don't shift a day). */
export function toDateString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parse "YYYY-MM-DD" as a local date at midnight. */
export function fromDateString(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Whole days from `today` to `date` (negative if past). */
export function daysUntil(date: string, today: Date = new Date()): number {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((fromDateString(date).getTime() - t.getTime()) / 86_400_000);
}

export function formatPlanDate(date: string | null): string {
  if (!date) return "No date";
  return fromDateString(date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

export function countdownLabel(date: string | null, today: Date = new Date()): string | null {
  if (!date) return null;
  const n = daysUntil(date, today);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n > 1) return `In ${n} days`;
  if (n === -1) return "Yesterday";
  return `${-n} days ago`;
}

/** Items grouped in menu order (Starter → Other), skipping empty courses. */
export function groupByCourse(items: PlanItem[]): { course: Course; label: string; items: PlanItem[] }[] {
  return COURSES.map((c) => ({ course: c.key, label: c.label, items: items.filter((i) => i.course === c.key) }))
    .filter((g) => g.items.length > 0);
}
