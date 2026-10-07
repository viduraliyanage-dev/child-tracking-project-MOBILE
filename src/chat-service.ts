import { equalTo, get, orderByChild, push, query, ref, serverTimestamp, set } from "firebase/database";
import { auth, db } from "./firebase";
import { assignedStudents, type AssignedStudent } from "./boarding-match";
import { normalizeChatText } from "./chat-data";

export async function sendChatMessage(student: AssignedStudent, driverId: string, text: string, role: "parent" | "driver"): Promise<void> {
  const message = normalizeChatText(text);
  const user = auth.currentUser;
  if (!user || !driverId) throw new Error("Sign in with an assigned driver to send messages.");
  const snapshot = await get(query(ref(db, "students"), orderByChild(role === "parent" ? "parentUid" : "driverId"), equalTo(role === "parent" ? user.uid : driverId)));
  const current = assignedStudents(snapshot.val()).find(child => child.firebaseKey === student.firebaseKey);
  if (!current || current.driverId !== driverId || current.accessStatus !== "active" || !current.parentUid) throw new Error("This child's driver or parent access has changed. Ask the nursery to check the assignment.");
  try {
    await set(push(ref(db, `driverChats/${driverId}/${current.firebaseKey}`)), {
      text: message, studentId: current.id, studentName: current.name,
      parentUid: current.parentUid, parentName: current.parentName || "Parent",
      senderUid: user.uid, senderRole: role, createdAt: serverTimestamp(),
    });
  } catch { throw new Error("Your message could not be sent. Check your connection and chat access."); }
}
