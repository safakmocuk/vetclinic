import type { Event } from '../../model';

export const stages = ['Planlandı', 'Geldi', 'Muayenede', 'Tamamlandı', 'İptal'] as const;
export type Appointment = {
  id: string; patientId: string; date: string; start: number; duration: number;
  doctor: string; room: string; reason: string; stage: typeof stages[number]; walkIn: boolean;
};
export type ScheduleBlock = { date: string; start: number; duration: number; doctor: string; room: string; reason: string };
export type AppointmentEvent =
  | { type: 'appointment'; value: Appointment }
  | { type: 'schedule-block'; value: ScheduleBlock };

export function blocked(appointment: Appointment, block: ScheduleBlock) {
  const normalize = (value: string) => value.toLocaleLowerCase('tr-TR');
  return appointment.stage !== 'İptal' && appointment.date === block.date &&
    appointment.start < block.start + block.duration && block.start < appointment.start + appointment.duration &&
    ((block.doctor && normalize(appointment.doctor) === normalize(block.doctor)) ||
     (block.room && normalize(appointment.room) === normalize(block.room)));
}


export function appointments(events: Event[]) {
  const result = new Map<string, Appointment>();
  for (const event of [...events].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))) {
    if (event.type === 'appointment') result.set(event.value.id, event.value);
  }
  return [...result.values()].sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
}

export function overlaps(a: Appointment, b: Appointment) {
  const normalize = (value: string) => value.toLocaleLowerCase('tr-TR');
  return a.id !== b.id && a.date === b.date && a.stage !== 'İptal' && b.stage !== 'İptal' &&
    a.start < b.start + b.duration && b.start < a.start + a.duration &&
    (normalize(a.doctor) === normalize(b.doctor) || normalize(a.room) === normalize(b.room));
}

export const clockTime = (minutes: number) => [Math.floor(minutes / 60), minutes % 60].map(value => String(value).padStart(2, '0')).join(':');
