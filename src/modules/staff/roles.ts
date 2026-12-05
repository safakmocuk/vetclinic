import type { Event } from '../../model';

export const staffRoles = ['admin', 'vet', 'reception', 'legacy'] as const;
export type StaffRole = typeof staffRoles[number];
export const roleLabels: Record<StaffRole, string> = {
  admin: 'Yönetici', vet: 'Hekim', reception: 'Resepsiyon', legacy: 'Personel',
};
export const isStaffRole = (value: unknown): value is StaffRole => staffRoles.some(role => role === value);
export function canWrite(role: StaffRole, type: Event['type']) {
  if (role === 'admin' || role === 'legacy') return true;
  const finance = type === 'service' || type === 'bill' || type === 'payment' || type === 'expense';
  if (role === 'vet') return !finance;
  return finance || type === 'patient' || type === 'appointment' || type === 'schedule-block' || type === 'vaccine-reminder';
}
