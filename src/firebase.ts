import { getFunctions, httpsCallable } from 'firebase/functions';
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, doc, getDocsFromServer, getFirestore, runTransaction } from 'firebase/firestore';
import type { Event } from './model';
import { localRows, saveEvents } from './storage';

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const clinicId = import.meta.env.VITE_FIREBASE_CLINIC_ID;
const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  projectId,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || projectId + '.firebaseapp.com',
});
const auth = getAuth(app);
const firestore = getFirestore(app);

export const observeUser = (callback: (uid: string | null) => void) =>
  onAuthStateChanged(auth, user => callback(user?.uid ?? null));
export const login = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password);
export const logout = () => signOut(auth);

export async function sync(scope: string, uid: string) {
  if (auth.currentUser?.uid !== uid) return;
  const stream = collection(firestore, 'clinics', clinicId, 'events');
  for (const { event, pending } of await localRows(scope)) {
    if (!pending) continue;
    if (auth.currentUser?.uid !== uid) return;
    const ref = doc(stream, event.id);
    await runTransaction(firestore, async tx => {
      if (auth.currentUser?.uid !== uid) throw new Error('Oturum değişti.');
      if (!(await tx.get(ref)).exists()) tx.set(ref, { ...event, actorUid: uid });
    });
    await saveEvents(scope, [event], false);
  }
  if (auth.currentUser?.uid !== uid) return;
  const snapshot = await getDocsFromServer(stream);
  const remote = snapshot.docs.map(item => {
    const { type, value, time } = item.data();
    return { id: item.id, type, value, time } as Event;
  });
  await saveEvents(scope, remote, false);
}

export function updateReminderPreferences(data: {
  clinic: string; id: string; code: string; action: 'subscribe' | 'stop'; subscription?: PushSubscriptionJSON;
}) {
  const { subscription, ...preferences } = data;
  return httpsCallable(getFunctions(app), 'vaccineReminderPreferences')(subscription ? { ...preferences, subscription } : preferences);
}
