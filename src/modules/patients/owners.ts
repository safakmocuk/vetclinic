import { today } from '../../model';
import type { Patient } from '../../model';

export type Owner = { id: string; name: string; phone: string; pets: Patient[] };
export const ownerIdOf = (patient: Patient) => patient.ownerId ?? patient.id;

export function groupOwners(patients: Patient[]) {
  const owners = new Map<string, Owner>();
  for (const patient of patients) {
    const id = ownerIdOf(patient);
    const owner = owners.get(id);
    if (owner) owner.pets.push(patient);
    else owners.set(id, { id, name: patient.owner, phone: patient.phone, pets: [patient] });
  }
  return [...owners.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export function ageOf(birthDate?: string) {
  const now = today();
  if (!birthDate || birthDate > now) return 'Belirtilmedi';
  const [year, month, day] = now.split('-').map(Number);
  const [birthYear, birthMonth, birthDay] = birthDate.split('-').map(Number);
  const months = (year - birthYear) * 12 + month - birthMonth - Number(day < birthDay);
  return months >= 12
    ? Math.floor(months / 12) + ' yaş' + (months % 12 ? ' ' + months % 12 + ' ay' : '')
    : months > 0 ? months + ' ay' : '1 aydan küçük';
}
