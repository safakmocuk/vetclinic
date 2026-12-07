import { ownerPath } from '../../paths';
export const careKinds = ['Aşı', 'İç parazit', 'Dış parazit'] as const;
export type CareKind = typeof careKinds[number];

export type VaccineReminder = {
  patientId: string;
  appointmentId?: string;
  kind?: CareKind | 'Randevu';
  vaccine: string;
  dueDate: string;
  sendOn: string;
  email: string;
  push: boolean;
  code: string;
};

export type ReminderEvent = { type: 'vaccine-reminder'; value: VaccineReminder };

export function ownerLink(clinic: string, id: string, code: string) {
  const params = new URLSearchParams({ clinic, id, code });
  return location.origin + ownerPath + '#' + params;
}
