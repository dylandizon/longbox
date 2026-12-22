import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

function hasRealValue(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !value.startsWith('your-');
}

let cachedDb: Firestore | null | undefined;

/** Returns the Firebase Admin Firestore instance, or null if server credentials are not configured. */
export function getAdminDb(): Firestore | null {
  if (cachedDb !== undefined) {
    return cachedDb;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!hasRealValue(projectId) || !hasRealValue(clientEmail) || !hasRealValue(rawPrivateKey)) {
    cachedDb = null;
    return null;
  }

  try {
    const privateKey = rawPrivateKey
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/\\n/g, '\n');
    const app =
      getApps().length > 0
        ? getApp()
        : initializeApp({
            credential: cert({ projectId, clientEmail, privateKey }),
          });
    cachedDb = getFirestore(app);
  } catch (err) {
    console.error('[firebaseAdmin] Failed to initialize:', err);
    cachedDb = null;
  }

  return cachedDb;
}
