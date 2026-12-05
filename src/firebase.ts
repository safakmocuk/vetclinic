import { isStaffRole } from './modules/staff/roles';
import type { StaffRole } from './modules/staff/roles';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendEmailVerification, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, doc, getDocFromServer, getDocsFromServer, getFirestore, limit, onSnapshot, orderBy, query, runTransaction } from 'firebase/firestore';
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
  let rejected = 0;
  for (const { event, pending } of await localRows(scope)) {
    if (!pending) continue;
    if (auth.currentUser?.uid !== uid) return;
    const ref = doc(stream, event.id);
    try {
      await runTransaction(firestore, async tx => {
        if (auth.currentUser?.uid !== uid) throw new Error('Oturum değişti.');
        if (!(await tx.get(ref)).exists()) tx.set(ref, { ...event, actorUid: uid });
      });
      await saveEvents(scope, [event], false);
    } catch (error) {
      if ((error as { code?: string }).code !== 'permission-denied') throw error;
      rejected++;
    }
  }
  if (auth.currentUser?.uid !== uid) return;
  const snapshot = await getDocsFromServer(stream);
  const remote = snapshot.docs.map(item => {
    const { type, value, time } = item.data();
    return { id: item.id, type, value, time } as Event;
  });
  await saveEvents(scope, remote, false);
  return rejected;
}

export function updateReminderPreferences(data: {
  clinic: string; id: string; code: string; action: 'subscribe' | 'stop'; subscription?: PushSubscriptionJSON;
}) {
  const { subscription, ...preferences } = data;
  return httpsCallable(getFunctions(app), 'vaccineReminderPreferences')(subscription ? { ...preferences, subscription } : preferences);
}


export type PortalPet = { id: string; name: string; species: string; breed: string; vaccines: string[] };
export type PortalRequest = { id: string; patient?: string; kind: string; text: string; proposedDate: string; reply: string; created: number };

export const observeAccount = (callback: (user: { uid: string; email: string | null; verified: boolean } | null) => void) =>
  onAuthStateChanged(auth, user => callback(user ? { uid: user.uid, email: user.email, verified: user.emailVerified } : null));
export async function registerOwner(email: string, password: string) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(user);
}
export async function verifyOwner() {
  if (auth.currentUser) await sendEmailVerification(auth.currentUser);
}
export function observeOwnerPets(uid: string, receive: (pets: PortalPet[]) => void, fail: () => void) {
  return onSnapshot(collection(firestore, 'ownerAccounts', uid, 'pets'),
    snapshot => receive(snapshot.docs.map(item => ({ ...item.data(), id: item.id } as PortalPet))), fail);
}
export function observeOwnerMessages(uid: string, shareId: string, receive: (items: PortalRequest[]) => void, fail: () => void) {
  return observeRequests(collection(firestore, 'ownerAccounts', uid, 'pets', shareId, 'messages'), receive, fail);
}
export function observeClinicRequests(receive: (items: PortalRequest[]) => void, fail: () => void) {
  return observeRequests(collection(firestore, 'clinics', clinicId, 'ownerRequests'), receive, fail);
}
function observeRequests(source: ReturnType<typeof collection>, receive: (items: PortalRequest[]) => void, fail: () => void) {
  return onSnapshot(query(source, orderBy('created', 'desc'), limit(100)),
    snapshot => receive(snapshot.docs.map(item => ({ ...item.data(), id: item.id } as PortalRequest))), fail);
}

export function publishOwnerShare(patient: { patientId: string; name: string; species: string; breed: string; vaccines: string[] }) {
  return httpsCallable<typeof patient & { clinicId: string }, { shareId: string; invite: string | null }>(getFunctions(app), 'publishOwnerShare')({ ...patient, clinicId });
}
export function revokeOwnerShare(patientId: string) {
  return httpsCallable(getFunctions(app), 'revokeOwnerShare')({ patientId, clinicId });
}
export function redeemOwnerShare(shareId: string, invite: string) {
  return httpsCallable(getFunctions(app), 'redeemOwnerShare')({ shareId, invite });
}
export function sendOwnerRequest(input: { shareId: string; kind: string; text: string; proposedDate: string }) {
  return httpsCallable(getFunctions(app), 'sendOwnerRequest')(input);
}
export function answerOwnerRequest(requestId: string, reply: string) {
  return httpsCallable(getFunctions(app), 'answerOwnerRequest')({ clinicId, requestId, reply });
}

export async function clinicRole(uid: string): Promise<StaffRole | null> {
  const key = 'vetklinik/staff/' + projectId + '/' + clinicId + '/' + uid;
  try {
    const membership = await getDocFromServer(doc(firestore, 'clinics', clinicId, 'staff', uid));
    const role = membership.exists() ? membership.data().role ?? 'legacy' : null;
    if (!isStaffRole(role)) {
      localStorage.removeItem(key);
      return null;
    }
    localStorage.setItem(key, role);
    return role;
  } catch (error) {
    if ((error as { code?: string }).code !== 'unavailable') throw error;
    const previous = localStorage.getItem(key);
    if (isStaffRole(previous)) return previous;
    throw error;
  }
}

export type AuditRow = { id: string; action: string; actor: string; at: number; target?: string };
export async function loadStaff() {
  const call = getFunctions(app);
  const [people, log] = await Promise.all([
    httpsCallable<{ clinicId: string }, Array<{ uid: string; role: StaffRole }>>(call, 'listClinicStaff')({ clinicId }),
    httpsCallable<{ clinicId: string }, AuditRow[]>(call, 'clinicAudit')({ clinicId }),
  ]);
  return { people: people.data, log: log.data };
}
export function setStaff(uid: string, role: StaffRole | 'remove') {
  return httpsCallable(getFunctions(app), 'setClinicStaff')({ clinicId, uid, role });
}
