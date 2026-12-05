import { createHash, randomBytes } from 'node:crypto';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

const hash = value => createHash('sha256').update(value).digest('hex');
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(value);
function requireId(value) {
  if (!validId(value)) throw new HttpsError('invalid-argument', 'Geçersiz kayıt kimliği.');
  return value;
}
function requireUser(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Oturum açın.');
  return request.auth.uid;
}
async function clinicAccess(request, db) {
  const uid = requireUser(request);
  const clinicId = requireId(request.data?.clinicId);
  const clinic = db.collection('clinics').doc(clinicId);
  if (!(await clinic.collection('staff').doc(uid).get()).exists) throw new HttpsError('permission-denied', 'Klinik erişimi yok.');
  return clinic;
}
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export const publishOwnerShare = onCall(async request => {
  const db = getFirestore();
  const clinic = await clinicAccess(request, db);
  const { patientId, name, species, breed, vaccines } = request.data;
  // Older clinic IDs may contain Unicode; the ID is never interpolated into a Firestore path.
  if (!clean(patientId, 80) || !clean(name, 80) || !['Kedi', 'Köpek', 'Diğer'].includes(species)) {
    throw new HttpsError('invalid-argument', 'Hasta bilgisi eksik.');
  }
  const summary = { name: clean(name, 80), species, breed: clean(breed, 80),
    vaccines: Array.isArray(vaccines) ? vaccines.slice(0, 50).filter(item => typeof item === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item)) : [] };
  const key = hash(clinic.id + '/' + clean(patientId, 80));
  const share = db.collection('ownerShares').doc(key);
  const token = randomBytes(24).toString('base64url');
  const assigned = await db.runTransaction(async tx => {
    const current = (await tx.get(share)).data();
    const ownerUid = current?.ownerUid ?? null;
    tx.set(share, {
      clinicId: clinic.id, patientId: clean(patientId, 80), summary, ownerUid,
      inviteHash: ownerUid ? null : hash(token), expires: Date.now() + 7 * 86400000, updatedAt: FieldValue.serverTimestamp(),
    });
    if (ownerUid) tx.set(db.doc('ownerAccounts/' + ownerUid + '/pets/' + key), { ...summary, clinicId: clinic.id });
    return Boolean(ownerUid);
  });
  return { shareId: key, invite: assigned ? null : token };
});

export const redeemOwnerShare = onCall(async request => {
  const uid = requireUser(request);
  if (request.auth.token.email_verified !== true) throw new HttpsError('failed-precondition', 'E-posta adresini doğrulayın.');
  const shareId = requireId(request.data?.shareId);
  const invite = request.data?.invite;
  if (typeof invite !== 'string' || !/^[\w-]{32}$/.test(invite)) throw new HttpsError('invalid-argument', 'Davet geçersiz.');
  const db = getFirestore();
  const ref = db.collection('ownerShares').doc(shareId);
  await db.runTransaction(async tx => {
    const share = (await tx.get(ref)).data();
    if (!share || share.ownerUid || share.expires < Date.now() || share.inviteHash !== hash(invite)) {
      throw new HttpsError('not-found', 'Davet geçersiz veya süresi dolmuş.');
    }
    tx.update(ref, { ownerUid: uid, inviteHash: null });
    tx.set(db.doc('ownerAccounts/' + uid + '/pets/' + shareId), { ...share.summary, clinicId: share.clinicId });
  });
  return { ok: true };
});

export const revokeOwnerShare = onCall(async request => {
  const db = getFirestore();
  const clinic = await clinicAccess(request, db);
  const patientId = clean(request.data?.patientId, 80);
  const key = hash(clinic.id + '/' + patientId);
  const ref = db.collection('ownerShares').doc(key);
  await db.runTransaction(async tx => {
    const share = (await tx.get(ref)).data();
    if (!share || share.clinicId !== clinic.id) return;
    if (share.ownerUid) tx.delete(db.doc('ownerAccounts/' + share.ownerUid + '/pets/' + key));
    tx.delete(ref);
  });
  return { ok: true };
});

export const sendOwnerRequest = onCall(async request => {
  const uid = requireUser(request);
  const shareId = requireId(request.data?.shareId);
  const kind = request.data?.kind;
  const text = clean(request.data?.text, 1000);
  const proposedDate = clean(request.data?.proposedDate, 10);
  if (!['Mesaj', 'Randevu talebi'].includes(kind) || !text ||
      (kind === 'Randevu talebi' && !/^\d{4}-\d{2}-\d{2}$/.test(proposedDate))) {
    throw new HttpsError('invalid-argument', 'Talep bilgileri eksik.');
  }
  const db = getFirestore();
  const ref = db.collection('ownerShares').doc(shareId);
  await db.runTransaction(async tx => {
    const share = (await tx.get(ref)).data();
    if (!share || share.ownerUid !== uid) throw new HttpsError('permission-denied', 'Hasta erişimi yok.');
    const requestRef = db.collection('clinics').doc(share.clinicId).collection('ownerRequests').doc();
    tx.create(requestRef, {
      ownerUid: uid, shareId, patient: share.summary.name, kind, text, proposedDate, reply: '', created: Date.now(),
    });
    tx.create(db.doc('ownerAccounts/' + uid + '/pets/' + shareId + '/messages/' + requestRef.id),
      { kind, text, proposedDate, reply: '', created: Date.now() });
  });
  return { ok: true };
});

export const answerOwnerRequest = onCall(async request => {
  const db = getFirestore();
  const clinic = await clinicAccess(request, db);
  const id = requireId(request.data?.requestId);
  const reply = clean(request.data?.reply, 1000);
  if (!reply) throw new HttpsError('invalid-argument', 'Yanıt gerekli.');
  await db.runTransaction(async tx => {
    const ref = clinic.collection('ownerRequests').doc(id);
    const item = (await tx.get(ref)).data();
    if (!item) throw new HttpsError('not-found', 'Talep bulunamadı.');
    const share = (await tx.get(db.collection('ownerShares').doc(item.shareId))).data();
    if (!share || share.ownerUid !== item.ownerUid || share.clinicId !== clinic.id) {
      throw new HttpsError('failed-precondition', 'Sahip paylaşımı artık etkin değil.');
    }
    tx.update(ref, { reply });
    tx.update(db.doc('ownerAccounts/' + item.ownerUid + '/pets/' + item.shareId + '/messages/' + id), { reply });
  });
  return { ok: true };
});
