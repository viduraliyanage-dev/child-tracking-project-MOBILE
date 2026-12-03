import { createContext, useContext, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { get, ref } from "firebase/database";
import { auth, db } from "./firebase";
import type { Role } from "./types";

type Session = { user: User | null; role: Role | null; driverId?: string; loading: boolean };
type AuthState = Session & {
  login: (email: string, password: string, expected: Role) => Promise<void>;
  logout: () => Promise<void>;
};
const Context = createContext<AuthState | null>(null);
const signedOut: Session = { user: null, role: null, loading: false };

function verifiedSession(user: User, profile: { role?: unknown; driverId?: unknown } | null): Session {
  if (profile?.role !== "parent" && profile?.role !== "driver") {
    throw new Error("This account does not have parent or driver access.");
  }
  return {
    user, role: profile.role, loading: false,
    driverId: profile.role === "driver" && typeof profile.driverId === "string" ? profile.driverId : undefined,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Publish the user and verified role together so a new account never inherits an old role.
  const [session, setSession] = useState<Session>({ ...signedOut, loading: true });
  const revision = useRef(0);
  const signingIn = useRef(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async user => {
      // Explicit login validates the selected role before exposing any signed-in UI.
      if (!active || signingIn.current) return;
      const currentRevision = ++revision.current;
      setSession({ ...signedOut, loading: Boolean(user) });
      if (!user) return;
      try {
        const profile = (await get(ref(db, `users/${user.uid}`))).val();
        if (!active || currentRevision !== revision.current || auth.currentUser?.uid !== user.uid) return;
        setSession(verifiedSession(user, profile));
      } catch {
        if (active && currentRevision === revision.current) setSession(signedOut);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  async function login(email: string, password: string, expected: Role) {
    if (signingIn.current) throw new Error("Sign-in is already in progress.");
    signingIn.current = true;
    const currentRevision = ++revision.current;
    setSession({ ...signedOut, loading: true });
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      const profile = (await get(ref(db, `users/${result.user.uid}`))).val();
      const next = verifiedSession(result.user, profile);
      if (next.role !== expected) throw new Error(`This account is not registered as a ${expected}.`);
      if (currentRevision !== revision.current || auth.currentUser?.uid !== result.user.uid) {
        throw new Error("Sign-in was cancelled. Please try again.");
      }
      setSession(next);
    } catch (error) {
      if (currentRevision === revision.current) {
        try { await signOut(auth); }
        finally { setSession(signedOut); }
      }
      throw error;
    } finally {
      signingIn.current = false;
    }
  }

  async function logout() {
    revision.current++;
    setSession(signedOut);
    await signOut(auth);
  }

  return <Context.Provider value={{ ...session, login, logout }}>{children}</Context.Provider>;
}

export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error("AuthProvider missing");
  return value;
}
