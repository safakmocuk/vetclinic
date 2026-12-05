import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

async function adminClinic(request) {
  const clinicId = request.data?.clinicId;
  if (!request.auth) throw new HttpsError('unauthenticated', 'Oturum açın.');
  if (typeof clinicId !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(clinicId)) throw new HttpsError('invalid-argument', 'Klinik geçersiz.');
  const clinic = getFirestore().collection('clinics').doc(clinicId);
  if ((await clinic.collection('staff').doc(request.auth.uid).get()).data()?.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Yönetici erişimi gerekli.');
  }
  return clinic;
}

export const listClinicStaff = onCall(async request => {
  const clinic = await adminClinic(request);
  const snapshot = await clinic.collection('staff').limit(200).get();
  return snapshot.docs.map(doc => ({ uid: doc.id, role: doc.data().role ?? 'legacy' }));
});

export const setClinicStaff = onCall(async request => {
  const clinic = await adminClinic(request);
  const actor = request.auth.uid;
  const { uid, role } = request.data;
  if (typeof uid !== 'string' || !uid || uid.length > 128 || uid.includes('/') || uid === actor ||
      !['admin', 'vet', 'reception', 'remove'].includes(role)) {
    throw new HttpsError('invalid-argument', 'Kendi rolünüzü değiştiremezsiniz. Geçerli bir personel ve rol seçin.');
  }
  if (role !== 'remove') await getAuth().getUser(uid);
  const target = clinic.collection('staff').doc(uid);
  await getFirestore().runTransaction(async tx => {
    if ((await tx.get(clinic.collection('staff').doc(actor))).data()?.role !== 'admin') throw new HttpsError('permission-denied', 'Yönetici erişimi gerekli.');
    if (role === 'remove') tx.delete(target);
    else tx.set(target, { role, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    tx.create(clinic.collection('staffAudit').doc(), { uid, role, actor, at: Date.now() });
  });
  return { ok: true };
});

export const clinicAudit = onCall(async request => {
  const clinic = await adminClinic(request);
  const [events, staff] = await Promise.all([
    clinic.collection('events').orderBy('time', 'desc').limit(100).get(),
    clinic.collection('staffAudit').orderBy('at', 'desc').limit(100).get(),
  ]);
  return [
    ...events.docs.map(doc => ({ id: doc.id, action: doc.data().type, actor: doc.data().actorUid, at: doc.data().time })),
    ...staff.docs.map(doc => ({ id: doc.id, action: 'Personel · ' + doc.data().role, actor: doc.data().actor, at: doc.data().at, target: doc.data().uid })),
  ].sort((a, b) => b.at - a.at).slice(0, 100);
});

export const clinicMonthlyReport = onCall(async request => {
  const clinic = await adminClinic(request);
  const month = request.data?.month;
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new HttpsError('invalid-argument', 'Dönem YYYY-AA biçiminde olmalı.');
  }
  const eventsRef = clinic.collection('events');
  const [monthly, schedule] = await Promise.all([
    eventsRef.where('type', 'in', ['payment', 'expense'])
      .where('value.date', '>=', month + '-01').where('value.date', '<=', month + '-31').limit(2001).get(),
    eventsRef.where('type', '==', 'appointment').limit(5001).get(),
  ]);
  if (monthly.size > 2000 || schedule.size > 5000) throw new HttpsError('resource-exhausted', 'Rapor kayıt sınırı aşıldı.');
  const appointments = new Map();
  let receivedCents = 0;
  let spentCents = 0;
  const events = [...monthly.docs, ...schedule.docs].map(doc => ({ ...doc.data(), eventId: doc.id }))
    .sort((a, b) => a.time - b.time || a.eventId.localeCompare(b.eventId));
  for (const event of events) {
    if (event.type === 'appointment') appointments.set(event.value.id, event.value);
    if (event.type === 'payment') receivedCents += event.value.cents;
    if (event.type === 'expense') spentCents += event.value.cents;
  }
  const visits = [...appointments.values()].filter(item => item.date.startsWith(month));
  return {
    month, receivedCents, spentCents, appointmentCount: visits.length,
    completed: visits.filter(item => item.stage === 'Tamamlandı').length,
    cancelled: visits.filter(item => item.stage === 'İptal').length,
  };
});
