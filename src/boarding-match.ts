import type { Student } from "./types";
import { isStudentAbsent } from "./attendance";

export type AssignedStudent = Student & { firebaseKey: string };

export function assignedStudents(records: Record<string, Student> | null): AssignedStudent[] {
  return Object.entries(records || {}).map(([firebaseKey, student]) => ({ ...student, firebaseKey }));
}

export function activeStudents(students: AssignedStudent[], driverId: string, now = Date.now()): AssignedStudent[] {
  return students.filter(student => student.driverId === driverId && student.accessStatus === "active" && !isStudentAbsent(student, now));
}

// A parent's pass contains the exact plain-text ID, never a database path or JSON.
export function matchStudentPass(records: Record<string, Student> | null, driverId: string, scannedId: string): AssignedStudent {
  if (!scannedId || !scannedId.trim() || scannedId.length > 512) {
    throw new Error("Invalid student QR code. Scan the pass from the parent Profile.");
  }
  const matches = activeStudents(assignedStudents(records), driverId).filter(student => student.id === scannedId);
  if (!matches.length) throw new Error("No active child assigned to you matches this student ID. The child may be marked absent today.");
  if (matches.length > 1) throw new Error("This student ID is duplicated. Ask the nursery to correct it.");
  return matches[0];
}
