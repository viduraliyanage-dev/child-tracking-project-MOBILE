import { equalTo, get, orderByChild, query, ref, runTransaction, set } from "firebase/database";
import { db } from "./firebase";
import { matchStudentPass, type AssignedStudent } from "./boarding-match";
import type { Student } from "./types";
import { isStudentAbsent } from "./attendance";

export type BoardingResult = { student: AssignedStudent; alreadyBoarded: boolean };

export async function boardStudent(scannedId: string, driverId: string): Promise<BoardingResult> {
  if (!driverId) throw new Error("No driver is linked to this account.");
  // Read the current assignments rather than trusting a potentially stale screen.
  const snapshot = await get(query(ref(db, "students"), orderByChild("driverId"), equalTo(driverId)));
  const student = matchStudentPass(snapshot.val() as Record<string, Student> | null, driverId, scannedId);
  const result = await runTransaction(ref(db, `students/${student.firebaseKey}/status`), status => {
    if (status === "boarded") return; // Repeated scans never duplicate boarding.
    return "boarded";
  }, { applyLocally: false });
  if (!result.committed && result.snapshot.val() !== "boarded") throw new Error("Boarding could not be saved. Please scan again.");
  return { student: { ...student, status: "boarded" }, alreadyBoarded: !result.committed };
}

export async function resetStudentBoarding(student: AssignedStudent, driverId: string): Promise<void> {
  if (student.driverId !== driverId || student.accessStatus !== "active" || isStudentAbsent(student)) throw new Error("This child is not available on your assignment.");
  await set(ref(db, `students/${student.firebaseKey}/status`), "waiting");
}
