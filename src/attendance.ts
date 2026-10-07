import type { Student } from "./types";

const DAY = 24 * 60 * 60 * 1000;
const COLOMBO_OFFSET = 5.5 * 60 * 60 * 1000;

export function endOfSchoolDay(now = Date.now()): number {
  return (Math.floor((now + COLOMBO_OFFSET) / DAY) + 1) * DAY - COLOMBO_OFFSET;
}

export function isStudentAbsent(student: Pick<Student, "absentUntil">, now = Date.now()): boolean {
  return typeof student.absentUntil === "number" && student.absentUntil > now;
}
