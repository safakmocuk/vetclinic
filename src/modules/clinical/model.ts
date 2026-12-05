export type ClinicalRecord =
  | { kind: 'exam'; complaint: string; findings: string; diagnosis: string; plan: string; alerts: string }
  | { kind: 'weight'; grams: number }
  | { kind: 'prescription'; drug: string; dose: string; route: string; frequency: string; duration: string; refills: number }
  | { kind: 'lab'; test: string; result: string; unit: string; range: string; status: 'İstendi' | 'Sonuçlandı' }
  | { kind: 'document'; name: string; mime: string; data: string };

export type ClinicalEvent = { type: 'clinical-record'; value: { patientId: string; date: string; recordId?: string } & ClinicalRecord };


export function currentClinical(events: ({ id: string; time: number } & ClinicalEvent)[]) {
  const records = new Map<string, { id: string; time: number } & ClinicalEvent>();
  for (const event of [...events].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))) {
    const id = event.value.recordId ?? event.id;
    records.set(id, { ...event, id });
  }
  return [...records.values()].sort((a, b) => b.value.date.localeCompare(a.value.date) || b.time - a.time);
}
