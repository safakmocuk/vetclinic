import type { Event } from '../../model';

export const categories = ['Aşı', 'İlaç', 'Sarf malzemesi', 'Diğer'] as const;

export type StockItem = {
  id: string;
  name: string;
  category: typeof categories[number];
  unit: string;
  initial: number;
  minimum: number;
  supplier?: string;
};

export type StockMovement = {
  itemId: string;
  delta: number;
  note: string;
  lot?: string;
  expiry?: string;
  prescriptionId?: string;
};

export type InventoryEvent =
  | { type: 'stock-item'; value: StockItem }
  | { type: 'stock-movement'; value: StockMovement };

export function inventoryRecords(events: Event[]) {
  const items = new Map<string, StockItem>();
  const movements = new Map<string, Array<{ id: string; time: number } & StockMovement>>();
  const balances = new Map<string, number>();

  for (const event of events) {
    if (event.type === 'stock-item') items.set(event.value.id, event.value);
    if (event.type === 'stock-movement') {
      const { itemId, delta } = event.value;
      const history = movements.get(itemId) ?? [];
      history.push({ ...event.value, id: event.id, time: event.time });
      movements.set(itemId, history);
      balances.set(itemId, (balances.get(itemId) ?? 0) + delta);
    }
  }

  return [...items.values()].map(item => {
    const history = (movements.get(item.id) ?? []).sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
    const lots = new Map<string, { lot: string; expiry: string; quantity: number }>();
    lots.set('', { lot: '', expiry: '', quantity: item.initial });
    for (const movement of history) {
      const lot = movement.lot ?? '';
      const expiry = movement.expiry ?? '';
      const key = lot + '/' + expiry;
      const bucket = lots.get(lot ? key : '') ?? { lot, expiry, quantity: 0 };
      bucket.quantity += movement.delta;
      lots.set(lot ? key : '', bucket);
    }
    return { ...item, quantity: item.initial + (balances.get(item.id) ?? 0), history: history.reverse(), lots: [...lots.values()] };
  }).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

const samples: StockItem[] = [
  { id: 'demo-karma', name: 'Kedi karma aşısı', category: 'Aşı', unit: 'doz', initial: 12, minimum: 5 },
  { id: 'demo-serum', name: 'Serum seti', category: 'Sarf malzemesi', unit: 'adet', initial: 3, minimum: 5 },
  { id: 'demo-gaz', name: 'Steril gazlı bez', category: 'Sarf malzemesi', unit: 'paket', initial: 24, minimum: 10 },
];

export const inventoryDemoEvents: Event[] = samples.map(value => ({
  id: value.id, time: 0, type: 'stock-item', value,
}));
