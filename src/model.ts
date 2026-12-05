import type { BillingEvent } from './modules/billing/model';
import type { AppointmentEvent } from './modules/appointments/model';
import type { ClinicalEvent } from './modules/clinical/model';
import type { ReminderEvent } from './modules/reminders/model';
import type { InventoryEvent } from './modules/inventory/model';

export type Species = 'Köpek' | 'Kedi' | 'Diğer';
export type Patient = {
  id: string;
  name: string;
  species: Species;
  breed: string;
  owner: string;
  ownerId?: string;
  birthDate?: string;
  features?: string;
  phone: string;
  chip: string;
  date: string;
  status: 'Aktif' | 'Takipte';
  color: string;
};
export type Entry = {
  id: string;
  patientId: string;
  kind: 'Muayene' | 'Aşı' | 'Randevu' | 'İç parazit' | 'Dış parazit';
  date: string;
  note: string;
};
export type Event = { id: string; time: number } & (
  { type: 'patient'; value: Patient } | { type: 'entry'; value: Entry } | InventoryEvent | ReminderEvent | ClinicalEvent | AppointmentEvent | BillingEvent
);

export const colors = ['green', 'orange', 'blue', 'pink', 'purple', 'sand'];
const sample: Patient[] = [
  { id: 'luna', name: 'Luna', species: 'Köpek', breed: 'Golden Retriever', owner: 'Zeynep Yılmaz', ownerId: 'demo-zeynep', birthDate: '2022-05-16', features: 'Altın sarısı, dişi.', phone: '0530 000 01 01', chip: '900215000123456', date: '2026-12-05', status: 'Aktif', color: 'green' },
  { id: 'misket', name: 'Misket', species: 'Kedi', breed: 'British Shorthair', owner: 'Emre Kaya', phone: '0530 000 01 02', chip: '900215000123457', date: '2026-12-04', status: 'Takipte', color: 'orange' },
  { id: 'paşa', name: 'Paşa', species: 'Köpek', breed: 'Maltese Terrier', owner: 'Elif Demir', phone: '0530 000 01 03', chip: '', date: '2026-12-03', status: 'Aktif', color: 'blue' },
  { id: 'zeytin', name: 'Zeytin', species: 'Kedi', breed: 'Tekir', owner: 'Mert Aydın', phone: '0530 000 01 04', chip: '900215000123458', date: '2026-12-02', status: 'Aktif', color: 'pink' },
  { id: 'badem', name: 'Badem', species: 'Köpek', breed: 'Poodle', owner: 'Zeynep Yılmaz', ownerId: 'demo-zeynep', phone: '0530 000 01 01', birthDate: '2024-08-03', features: 'Krem renkli, erkek.', chip: '', date: '2026-12-01', status: 'Takipte', color: 'purple' },
  { id: 'fistik', name: 'Fıstık', species: 'Diğer', breed: 'Muhabbet kuşu', owner: 'Deniz Şahin', phone: '0530 000 01 06', chip: '', date: '2026-11-30', status: 'Aktif', color: 'sand' },
];
export const demoEvents: Event[] = [
  ...sample.map((value, index): Event => ({ id: 'demo-' + value.id, time: -index, type: 'patient', value })),
  { id: 'demo-visit', time: 1, type: 'entry', value: { id: 'visit', patientId: 'luna', kind: 'Muayene', date: '2026-12-05', note: 'Rutin kontrol tamamlandı.' } },
  { id: 'demo-shot', time: 2, type: 'entry', value: { id: 'shot', patientId: 'misket', kind: 'Aşı', date: '2026-12-04', note: 'Karma aşı uygulandı.' } },
  { id: 'demo-appointment', time: 3, type: 'entry', value: { id: 'appointment', patientId: 'luna', kind: 'Randevu', date: '2026-12-19', note: 'Kontrol randevusu.' } },
];

export function records(events: Event[]) {
  const patients = new Map<string, Patient>();
  const entries = new Map<string, Entry>();
  for (const event of [...events].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))) {
    if (event.type === 'patient') patients.set(event.value.id, event.value);
    else if (event.type === 'entry') entries.set(event.value.id, event.value);
  }
  const patientList = [...patients.values()].map(patient => {
    if (!patient.ownerId || patient.ownerId === patient.id) return patient;
    const anchor = patients.get(patient.ownerId);
    if (!anchor || (anchor.ownerId && anchor.ownerId !== anchor.id)) return patient;
    return { ...patient, owner: anchor.owner, phone: anchor.phone };
  });
  return {
    patients: patientList.sort((a, b) => b.date.localeCompare(a.date)),
    entries: [...entries.values()].sort((a, b) => b.date.localeCompare(a.date)),
  };
}

export const formatDate = (date: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date());
}
