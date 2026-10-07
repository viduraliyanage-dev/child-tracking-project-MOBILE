import { ref, set } from "firebase/database";
import { endOfSchoolDay } from "./attendance";
import { auth, db } from "./firebase";
import type { AssignedStudent } from "./boarding-match";

export async function setStudentAbsence(student: AssignedStudent, absent: boolean): Promise<void> {
  if (!auth.currentUser || student.parentUid !== auth.currentUser.uid || student.accessStatus !== "active") {
    throw new Error("You can only change attendance for your linked active children.");
  }
  try {
    await set(ref(db, `students/${student.firebaseKey}/absentUntil`), absent ? endOfSchoolDay() : 0);
  } catch {
    throw new Error("Attendance could not be saved. Check your connection or contact the nursery.");
  }
}
