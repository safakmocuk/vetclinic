import { createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret, defineString } from 'firebase-functions/params';
import { sendNotification } from 'web-push';

initializeApp();
const db = getFirestore();
const resendKey = defineSecret('RESEND_API_KEY');
const pushPrivateKey = defineSecret('WEB_PUSH_PRIVATE_KEY');
const pushPublicKey = defineString('WEB_PUSH_PUBLIC_KEY');
const sender = defineString('REMINDER_FROM_EMAIL');
const appOrigin = defineString('REMINDER_APP_ORIGIN');
const jobs = db.collection('vaccineReminderJobs');
const fiveMinutes = 5 * 60_000;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const validClinic = /^[a-zA-Z0-9_-]{1,120}$/;

function jobRef(clinic, id, channel) {
  const key = createHash('sha256').update(JSON.stringify([clinic, id, channel])).digest('hex');
  return jobs.doc(key);
}

function localDate(date, time) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const midnight = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(+midnight) || midnight.toISOString().slice(0, 10) !== date) return NaN;
  return Date.parse(date + 'T' + time + '+03:00');
}

export const prepareVaccineReminder = onDocumentCreated({
  document: 'clinics/{clinic}/events/{id}', retry: true,
}, async event => {
  const record = event.data?.data();
  if (record?.type !== 'vaccine-reminder') return;
  const { clinic, id } = event.params;
  const value = record.value;
  if (!value.email && !value.push) return;
  const scheduled = localDate(value.sendOn, '09:00:00');
  const expires = localDate(value.dueDate, '23:59:59');
  if (!validClinic.test(clinic) || !uuid.test(id) || !uuid.test(value.code) ||
      !Number.isFinite(scheduled) || !Number.isFinite(expires) || scheduled > expires) return;
  const channels = [value.email && 'email', value.push && 'push'].filter(Boolean);
  await Promise.all(channels.map(async channel => {
    const ref = jobRef(clinic, id, channel);
    try {
      await ref.create({
        clinic, id, channel, value, scheduled, expires, attempts: 0,
        state: channel === 'email' ? 'queued' : 'waiting',
        ...(channel === 'email' ? { nextAttempt: Timestamp.fromMillis(scheduled) } : {}),
      });
    } catch (error) {
      if (error.code !== 6 && error.code !== 'already-exists') throw error;
    }
  }));
});

function validSubscription(subscription) {
  const { endpoint, keys } = subscription ?? {};
  if (typeof endpoint !== 'string' || endpoint.length > 2048 ||
      !/^[A-Za-z0-9_-]{87}$/.test(keys?.p256dh ?? '') ||
      !/^[A-Za-z0-9_-]{22}$/.test(keys?.auth ?? '')) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      (url.hostname === 'fcm.googleapis.com' || url.hostname === 'updates.push.services.mozilla.com' ||
       url.hostname === 'web.push.apple.com' || url.hostname.endsWith('.push.apple.com'));
  } catch { return false; }
}

export const vaccineReminderPreferences = onCall(async request => {
  const { clinic, id, code, action, subscription } = request.data ?? {};
  if (typeof clinic !== 'string' || typeof id !== 'string' || typeof code !== 'string' ||
      !validClinic.test(clinic) || !uuid.test(id) || !uuid.test(code) ||
      !['subscribe', 'stop'].includes(action)) throw new HttpsError('invalid-argument', 'Bağlantı geçersiz.');
  if (action === 'subscribe' && !validSubscription(subscription)) {
    throw new HttpsError('invalid-argument', 'Bildirim aboneliği geçersiz.');
  }
  const reminder = db.doc('clinics/' + clinic + '/events/' + id);
  const push = jobRef(clinic, id, 'push');
  const email = jobRef(clinic, id, 'email');
  await db.runTransaction(async tx => {
    const [record, pushJob, emailJob] = await tx.getAll(reminder, push, email);
    if (record.data()?.type !== 'vaccine-reminder' || record.data()?.value.code !== code) {
      throw new HttpsError('not-found', 'Bağlantı geçersiz veya henüz eşitlenmedi.');
    }
    if (!pushJob.exists && !emailJob.exists) throw new HttpsError('unavailable', 'Gönderim henüz hazırlanıyor.');
    if (action === 'stop') {
      for (const job of [pushJob, emailJob]) {
        if (job.exists) tx.update(job.ref, {
          state: 'stopped', nextAttempt: FieldValue.delete(), subscription: FieldValue.delete(), lease: FieldValue.delete(),
        });
      }
      return;
    }
    const job = pushJob.data();
    if (!job || !['waiting', 'queued'].includes(job.state) || job.expires < Date.now() || job.lease) {
      throw new HttpsError('failed-precondition', 'Bu hatırlatma için mobil bildirim etkinleştirilemiyor.');
    }
    tx.update(push, {
      subscription: { endpoint: subscription.endpoint, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } },
      state: 'queued', nextAttempt: Timestamp.fromMillis(Math.max(Date.now(), job.scheduled)),
    });
  });
  return { ok: true };
});

async function deliver(key, job) {
  const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeZone: 'Europe/Istanbul' }).format(new Date(job.expires));
  const kind = job.value.kind ?? 'Aşı';
  const title = kind + ' hatırlatması';
  const label = kind === 'Aşı' ? 'aşı' : kind === 'Randevu' ? 'randevu' : 'uygulama';
  const origin = new URL(appOrigin.value()).origin;
  const preferences = new URL('/sahip', origin);
  preferences.hash = new URLSearchParams({ clinic: job.clinic, id: job.id, code: job.value.code }).toString();
  if (job.channel === 'email') {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(15_000),
      headers: { Authorization: 'Bearer ' + resendKey.value(), 'Content-Type': 'application/json', 'Idempotency-Key': 'vaccine/' + key },
      body: JSON.stringify({
        from: sender.value(), to: [job.value.email], subject: 'Veteriner kliniği · ' + title,
        text: job.value.vaccine + ' için planlanan ' + label + ' tarihi: ' + date + '.\n\nBildirim tercihleri: ' + preferences,
      }),
    });
    if (!response.ok) throw new Error('E-posta gönderim durumu: ' + response.status);
  } else {
    await sendNotification(job.subscription, JSON.stringify({
      title,
      body: 'Planlanan ' + label + ' tarihi: ' + date,
      tag: key,
    }), {
      TTL: Math.max(0, Math.min(86_400, Math.floor((job.expires - Date.now()) / 1000))),
      timeout: 15_000,
      topic: key.slice(0, 32),
      vapidDetails: { subject: origin, publicKey: pushPublicKey.value(), privateKey: pushPrivateKey.value() },
    });
  }
}

async function processJob(ref) {
  const now = Date.now();
  const lease = crypto.randomUUID();
  const job = await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    if (data?.state !== 'queued' || !data.nextAttempt || data.nextAttempt.toMillis() > now) return;
    if (data.expires < now || data.attempts >= 5) {
      tx.update(ref, { state: data.expires < now ? 'expired' : 'failed', nextAttempt: FieldValue.delete(), lease: FieldValue.delete() });
      return;
    }
    tx.update(ref, { lease, attempts: data.attempts + 1, nextAttempt: Timestamp.fromMillis(now + fiveMinutes) });
    return data;
  });
  if (!job) return;
  let delivered = false;
  let invalidSubscription = false;
  try {
    if (job.value.kind === 'Randevu') {
      const matches = await db.collection('clinics').doc(job.clinic).collection('events')
        .where('type', '==', 'appointment').where('value.id', '==', job.value.appointmentId).get();
      const current = matches.docs.map(doc => ({ ...doc.data(), eventId: doc.id }))
        .sort((a, b) => b.time - a.time || b.eventId.localeCompare(a.eventId))[0]?.value;
      if (!current || current.date !== job.value.dueDate || current.stage !== 'Planlandı') {
        await db.runTransaction(async tx => {
          if ((await tx.get(ref)).data()?.lease === lease) {
            tx.update(ref, { state: 'stopped', nextAttempt: FieldValue.delete(), lease: FieldValue.delete() });
          }
        });
        return;
      }
    }
    await deliver(ref.id, job);
    delivered = true;
  } catch (error) {
    invalidSubscription = job.channel === 'push' && [404, 410].includes(error.statusCode);
    console.warn('Hatırlatma sağlayıcısı gönderimi tamamlayamadı.', { channel: job.channel, status: error.statusCode ?? null });
  }
  await db.runTransaction(async tx => {
    const current = (await tx.get(ref)).data();
    if (current?.lease !== lease) return;
    const update = { lease: FieldValue.delete() };
    if (delivered) Object.assign(update, { state: 'sent', sentAt: FieldValue.serverTimestamp(), nextAttempt: FieldValue.delete() });
    if (invalidSubscription) Object.assign(update, {
      state: 'waiting', attempts: 0, subscription: FieldValue.delete(), nextAttempt: FieldValue.delete(),
    });
    tx.update(ref, update);
  });
}

export const sendVaccineReminders = onSchedule({
  schedule: 'every 5 minutes', timeoutSeconds: 240, timeZone: 'Europe/Istanbul', secrets: [resendKey, pushPrivateKey],
}, async () => {
  const due = await jobs.where('nextAttempt', '<=', Timestamp.now()).orderBy('nextAttempt').limit(100).get();
  for (let index = 0; index < due.docs.length; index += 10) {
    await Promise.all(due.docs.slice(index, index + 10).map(doc => processJob(doc.ref)));
  }
});

export { answerOwnerRequest, publishOwnerShare, redeemOwnerShare, revokeOwnerShare, sendOwnerRequest } from './owner.js';
export { clinicAudit, clinicMonthlyReport, listClinicStaff, setClinicStaff } from './staff.js';
