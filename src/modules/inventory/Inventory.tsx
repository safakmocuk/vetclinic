import { useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, ArrowDownUp, ChevronRight, Package, Plus, Search } from 'lucide-react';
import { Modal } from '../../core/Modal';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import { formatDate, today } from '../../model';
import type { Event } from '../../model';
import { categories, inventoryDemoEvents, inventoryRecords } from './model';
import type { InventoryEvent, StockItem } from './model';

type Product = ReturnType<typeof inventoryRecords>[number];
const dateTime = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

function StockForm({ product, write, close }: {
  product?: Product;
  write: (event: InventoryEvent) => Promise<void>;
  close: () => void;
}) {
  const [direction, setDirection] = useState('in');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? '').trim();
    const amount = Number(read('amount'));
    const minimum = Number(read('minimum'));
    const note = read('note');
    const name = read('name');
    const unit = read('unit');

    if (product && !note) { setError('Hareket nedeni gerekli.'); return; }
    if (!product && (!name || !unit)) { setError('Ürün adı ve stok birimi gerekli.'); return; }
    const delta = direction === 'out' ? -amount : amount;
    const bucket = product?.lots[Number(read('lotIndex'))];
    const lot = delta < 0 ? bucket?.lot ?? '' : read('lot');
    const expiry = delta < 0 ? bucket?.expiry ?? '' : read('expiry');
    if (product && expiry && !lot) { setError('Son kullanma tarihi için parti numarası girin.'); return; }
    if (product && delta < 0 && (!bucket || bucket.quantity < amount)) {
      setError('Çıkış miktarı seçilen partinin stoğunu aşamaz.'); return;
    }
    if (product && delta < 0 && product.quantity + delta < 0) {
      setError('Çıkış miktarı mevcut stoğu aşamaz.'); return;
    }
    setError('');
    setBusy(true);
    try {
      await write(product ? { type: 'stock-movement', value: { itemId: product.id, delta, note, lot, expiry } } : {
        type: 'stock-item',
        value: { id: crypto.randomUUID(), name, unit, initial: amount, minimum, supplier: read('supplier'), category: read('category') as StockItem['category'] },
      });
      close();
    } catch {
      setError('Stok kaydı cihazda saklanamadı.');
      setBusy(false);
    }
  }

  return <Modal title={product ? 'Stok hareketi ekle' : 'Yeni stok ürünü'} close={close}>
    <form className="form" onSubmit={submit}>
      {product ? <>
        <p>{product.name} · Mevcut stok: {product.quantity} {product.unit}</p>
        <div className="form-grid">
          <label>Hareket türü<select name="direction" value={direction} onChange={event => setDirection(event.target.value)}><option value="in">Stok girişi</option><option value="out">Stok çıkışı</option></select></label>
          <label>Miktar<input type="number" name="amount" min={1} max={1000000} step={1} required /></label>
        </div>
        {direction === 'in' ? <div className="form-grid"><label>Parti numarası<input name="lot" maxLength={80} /></label>
          <label>Son kullanma tarihi<input name="expiry" type="date" /></label></div> :
          <label>Stok partisi<select name="lotIndex">{product.lots.map((item, index) =>
            <option key={index} value={index}>{item.lot || 'Partisiz stok'} · {item.expiry || 'Tarih yok'} · {item.quantity} {product.unit}</option>)}</select></label>}
        <label>Hareket nedeni<input name="note" maxLength={240} required /></label>
      </> : <>
        <label>Tedarikçi<input name="supplier" maxLength={120} /></label>
        <label>Ürün adı<input name="name" maxLength={100} required /></label>
        <div className="form-grid">
          <label>Kategori<select name="category">{categories.map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Stok birimi<input name="unit" placeholder="doz, adet, paket…" maxLength={24} required /></label>
          <label>Başlangıç stoğu<input name="amount" type="number" min={0} max={1000000} step={1} defaultValue={0} required /></label>
          <label>Düşük stok eşiği<input name="minimum" type="number" min={0} max={1000000} step={1} defaultValue={0} required /></label>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="form-actions"><button type="button" className="secondary" disabled={busy} onClick={close}>Vazgeç</button><button className="primary" disabled={busy}>Kaydet</button></div>
    </form>
  </Modal>;
}

function Inventory({ events, ready, persist }: ModuleContext) {
  const [query, setQuery] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [form, setForm] = useState<'new' | 'movement'>();
  const products = inventoryRecords(events);
  const product = products.find(item => item.id === selected);
  const low = products.filter(item => item.quantity <= item.minimum).length;
  const term = query.trim().toLocaleLowerCase('tr');
  const filtered = products.filter(item =>
    (item.name + ' ' + item.category).toLocaleLowerCase('tr').includes(term) &&
    (!lowOnly || item.quantity <= item.minimum),
  );

  async function write(event: InventoryEvent) {
    const record: Event = { ...event, id: crypto.randomUUID(), time: Date.now() };
    await persist(record);
  }

  return <>
    <div className="page-heading"><div><h1>Stok yönetimi</h1><p>Aşı, ilaç ve sarf malzemelerinin stok hareketlerini izleyin.</p></div>
      <button className="primary" disabled={!ready} onClick={() => setForm('new')}><Plus size={18} /> Yeni ürün</button>
    </div>
    <div className="stats">
      <article className="stat"><span className="stat-icon green"><Package size={20} /></span><div><p>Toplam ürün</p><strong>{products.length}</strong></div></article>
      <article className="stat"><span className="stat-icon orange"><AlertTriangle size={20} /></span><div><p>Düşük stok</p><strong>{low}</strong></div></article>
    </div>
    <section className="panel" aria-label="Stok listesi">
      <div className="panel-head"><div><h2>Ürün listesi</h2><p>{filtered.length} ürün</p></div>
        <div className="tools">
          <label className="search"><Search size={17} /><input aria-label="Ürün veya kategori ara" placeholder="Ürün veya kategori ara…" value={query} onChange={event => setQuery(event.target.value)} /></label>
          <button className="secondary" aria-pressed={lowOnly} onClick={() => setLowOnly(!lowOnly)}>Düşük stok</button>
        </div>
      </div>
      <div className="table-scroll"><table><thead><tr><th>Ürün</th><th>Kategori</th><th>Mevcut stok</th><th>Alt sınır</th><th>Durum</th><th><span className="sr-only">İşlemler</span></th></tr></thead>
        <tbody>{filtered.map(item => <tr key={item.id}>
          <td><button className="name" onClick={() => setSelected(item.id)}>{item.name}</button></td>
          <td>{item.category}</td><td>{item.quantity} {item.unit}</td><td>{item.minimum} {item.unit}</td>
          <td><span className={'status ' + (item.quantity <= item.minimum ? 'is-follow' : 'is-active')}><i />{item.quantity < 0 ? 'Sayım gerekli' : item.quantity === 0 ? 'Tükendi' : item.quantity <= item.minimum ? 'Düşük stok' : 'Yeterli'}</span></td>
          <td><button className="icon-button" aria-label={item.name + ' stok detayını aç'} onClick={() => setSelected(item.id)}><ChevronRight size={18} /></button></td>
        </tr>)}</tbody></table></div>
      {filtered.length === 0 && <p className="empty">{ready ? 'Ürün bulunamadı.' : 'Stok listesi yükleniyor…'}</p>}
    </section>
    {product && !form && <Modal title={product.name} close={() => setSelected(undefined)}>
      <p>{product.category} · {product.quantity} {product.unit} mevcut</p>
      <div className="detail-actions"><button className="primary" onClick={() => setForm('movement')}><ArrowDownUp size={16} /> Stok hareketi</button></div>
      {product.supplier && <p>Tedarikçi: {product.supplier}</p>}
      {product.lots.some(item => item.lot) && <><h3>Parti stokları</h3>
        {product.lots.filter(item => item.lot).map(item => <div className="history" key={item.lot + '/' + item.expiry}>
          <strong>{item.lot} · {item.quantity} {product.unit}</strong>
          <p>{item.expiry ? formatDate(item.expiry) : 'Tarih belirtilmedi'}{item.expiry && item.expiry < today() && item.quantity > 0 ? ' · Süresi doldu' : ''}</p>
        </div>)}</>}
      <h3>Hareket geçmişi</h3>
      {product.history.map(movement => <div key={movement.id} className="history">
        <strong>{movement.delta > 0 ? '+' : ''}{movement.delta} {product.unit}</strong>
        <time>{dateTime.format(movement.time)}</time><p>{movement.note}</p>
      </div>)}
      <div className="history"><strong>Başlangıç stoğu</strong><p>{product.initial} {product.unit}</p></div>
    </Modal>}
    {form && <StockForm product={form === 'movement' ? product : undefined} write={write} close={() => setForm(undefined)} />}
  </>;
}

export const inventoryModule: ClinicModule = {
  id: 'inventory', name: 'Stok yönetimi', icon: Package, Screen: Inventory, demoEvents: inventoryDemoEvents,
};
