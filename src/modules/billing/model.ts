import type { Event } from '../../model';

export type Service = { id: string; name: string; cents: number };
export type Bill = {
  id: string; patientId: string; date: string; status: 'Teklif' | 'Hizmet dökümü';
  lines: Array<{ name: string; cents: number; quantity: number }>;
};
export type Payment = { billId: string; date: string; cents: number; method: 'Nakit' | 'Kart' | 'Havale' };
export type Expense = { date: string; cents: number; note: string };
export type BillingEvent =
  | { type: 'service'; value: Service }
  | { type: 'bill'; value: Bill }
  | { type: 'payment'; value: Payment }
  | { type: 'expense'; value: Expense };

export const money = (cents: number) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(cents / 100);
export const billTotal = (bill: Bill) => bill.lines.reduce((sum, line) => sum + line.cents * line.quantity, 0);

export function billingRecords(events: Event[]) {
  const services: Service[] = [];
  const bills = new Map<string, Bill>();
  const payments: Payment[] = [];
  const expenses: Expense[] = [];
  for (const event of [...events].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))) {
    if (event.type === 'service') services.push(event.value);
    if (event.type === 'bill') bills.set(event.value.id, event.value);
    if (event.type === 'payment') payments.push(event.value);
    if (event.type === 'expense') expenses.push(event.value);
  }
  return { services, bills: [...bills.values()].reverse(), payments, expenses };
}
