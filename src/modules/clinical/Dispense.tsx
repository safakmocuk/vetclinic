import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../../core/Modal';
import type { ModuleContext } from '../../core/modules';
import { today } from '../../model';
import { inventoryRecords } from '../inventory/model';

export function Dispense({ events, persist, prescription, close }: Pick<ModuleContext, 'events' | 'persist'> & {
  prescription: { id: string; drug: string }; close: () => void;
}) {
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inStock = inventoryRecords(events).filter(item => item.category === 'İlaç' || item.category === 'Aşı');
  const product = inStock.find(item => item.id === selected) ?? inStock[0];
  const usable = product?.lots.filter(item => item.quantity > 0 && (!item.expiry || item.expiry >= today())) ?? [];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !product) return;
    const data = new FormData(event.currentTarget);
    const lot = usable[Number(data.get('lot'))];
    const quantity = Number(data.get('quantity'));
    if (!lot || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > lot.quantity) {
      setError('Verilen miktar kullanılabilir parti stoğunu aşamaz.'); return;
    }
    setBusy(true);
    try {
      await persist({
        type: 'stock-movement', id: crypto.randomUUID(), time: Date.now(),
        value: { itemId: product.id, delta: -quantity, note: 'Reçete teslimi · ' + prescription.drug,
          lot: lot.lot, expiry: lot.expiry, prescriptionId: prescription.id },
      });
      close();
    } catch { setError('Stok hareketi kaydedilemedi.'); }
    finally { setBusy(false); }
  }
  return <Modal title="Reçete teslimi" close={() => { if (!busy) close(); }}>
    <form className="form" onSubmit={save}>
      <p>{prescription.drug}</p>
      <label>Stok ürünü<select value={product?.id ?? ''} onChange={event => setSelected(event.target.value)} required>
        {inStock.map(item => <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}
      </select></label>
      <label>Parti<select key={product?.id} name="lot" required>
        {usable.map((item, index) => <option key={index} value={index}>{item.lot || 'Partisiz stok'} · {item.quantity} {product?.unit}</option>)}
      </select></label>
      <label>Teslim edilen miktar<input name="quantity" type="number" min="1" max="1000000" step="1" required /></label>
      {!usable.length && <p>Seçilen ürün için kullanılabilir parti yok.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || !usable.length}>Teslimi kaydet ve stoktan düş</button>
    </form>
  </Modal>;
}
