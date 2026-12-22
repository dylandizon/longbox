import { useEffect, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import { AuthContext } from './authContextValue';

async function syncUserProfile(user: User): Promise<void> {
  if (!db) return;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const payload = {
      email: user.email ?? null,
      displayName: user.displayName ?? null,
      photoURL: user.photoURL ?? null,
      updatedAt: serverTimestamp(),
      ...(snap.exists() ? {} : { createdAt: serverTimestamp(), preferences: { defaultLanguage: 'en' } }),
    };
    await setDoc(ref, payload, { merge: true });
  } catch {
    // Non-blocking: auth still succeeds if Firestore isn't provisioned yet.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
      if (nextUser) {
        void syncUserProfile(nextUser);
      }
    });

    return unsubscribe;
  }, []);

  async function signInWithGoogle(): Promise<void> {
    if (!auth || !googleProvider) {
      throw new Error('Firebase Auth is not configured.');
    }
    await signInWithPopup(auth, googleProvider);
  }

  async function signInWithEmail(email: string, password: string): Promise<void> {
    if (!auth) {
      throw new Error('Firebase Auth is not configured.');
    }
    await signInWithEmailAndPassword(auth, email, password);
  }

  async function signUpWithEmail(email: string, password: string): Promise<void> {
    if (!auth) {
      throw new Error('Firebase Auth is not configured.');
    }
    await createUserWithEmailAndPassword(auth, email, password);
  }

  async function signOut(): Promise<void> {
    if (!auth) return;
    await firebaseSignOut(auth);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isConfigured: isFirebaseConfigured,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
