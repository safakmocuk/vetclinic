import { useState } from 'react';
import type { FormEvent } from 'react';
import { Banknote, Plus, Printer } from 'lucide-react';
import { Modal } from '../../core/Modal';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import { formatDate, records, today } from '../../model';
import { billingRecords, billTotal, money } from './model';
import type { Bill, BillingEvent, Payment } from './model';

const methods = ['Nakit', 'Kart', 'Havale'] as const;

function Billing({ events, ready, persist }: ModuleContext) {
  const [mode, setMode] = useState<'service' | 'bill' | 'payment' | 'expense'>();
  const [selected, setSelected] = useState<string>();
  const [dataRows, setDataRows] = useState([0]);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { patients } = records(events);
  const { services, bills, payments, expenses } = billingRecords(events);
  const bill = bills.find(item => item.id === selected);
  const paid = (item: Bill) => payments.filter(payment => payment.billId === item.id).reduce((sum, payment) => sum + payment.cents, 0);
  const balance = bill ? billTotal(bill) - paid(bill) : 0;
  const revenue = payments.filter(payment => payment.date.startsWith(month)).reduce((sum, payment) => sum + payment.cents, 0);
  const spending = expenses.filter(expense => expense.date.startsWith(month)).reduce((sum, expense) => sum + expense.cents, 0);

  function open(next: typeof mode) {
    setError('');
    setDataRows([0]);
    setMode(next);
  }
  function write(event: BillingEvent) {
    return persist({ ...event, id: crypto.randomUUID(), time: Date.now() });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').trim();
    const cents = Math.round(Number(read('amount')) * 100);
    const date = read('date') || today();
    setError('');
    setBusy(true);
    try {
      if (mode === 'service') {
        if (!read('name')) throw new Error('Hizmet adı gerekli.');
        await write({ type: 'service', value: { id: crypto.randomUUID(), name: read('name'), cents } });
      } else if (mode === 'bill') {
        const lines = dataRows.map(index => {
          const service = services.find(item => item.id === read('service' + index));
          if (!service) throw new Error('Her satır için bir hizmet seçin.');
          return { name: service.name, cents: service.cents, quantity: Number(read('qty' + index)) };
        });
        await write({ type: 'bill', value: { id: crypto.randomUUID(), patientId: read('patient'), date, status: 'Teklif', lines } });
      } else if (mode === 'payment' && bill?.status === 'Hizmet dökümü') {
        if (cents < 1 || cents > balance) throw new Error('Tahsilat tutarı bakiyeyi aşamaz.');
        await write({ type: 'payment', value: { billId: bill.id, date, cents, method: read('method') as Payment['method'] } });
      } else if (mode === 'expense') {
        if (!read('name')) throw new Error('Gider açıklaması gerekli.');
        await write({ type: 'expense', value: { note: read('name'), cents, date } });
      }
      open(undefined);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Kayıt saklanamadı.'); }
    finally { setBusy(false); }
  }
  async function approve(item: Bill) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await write({ type: 'bill', value: { ...item, status: 'Hizmet dökümü' } }); }
    catch { setError('Döküm saklanamadı.'); }
    finally { setBusy(false); }
  }

  return <>
    <div className="page-heading"><div><h1>Hizmet ve tahsilat</h1><p>Hizmet fiyatlarını, teklifleri, tahsilatları ve giderleri izleyin.</p></div>
      <button className="primary" disabled={!ready || !patients.length || !services.length} onClick={() => open('bill')}><Plus size={16} /> Yeni teklif</button></div>
    <div className="stats">
      <article className="stat"><div><p>Aylık tahsilat</p><strong>{money(revenue)}</strong></div></article>
      <article className="stat"><div><p>Aylık gider</p><strong>{money(spending)}</strong></div></article>
      <article className="stat"><div><p>Açık bakiye</p><strong>{money(bills.filter(item => item.status === 'Hizmet dökümü').reduce((sum, item) => sum + Math.max(0, billTotal(item) - paid(item)), 0))}</strong></div></article>
    </div>
    <section className="panel">
      <div className="panel-head"><h2>Hasta hesapları</h2><div className="tools">
        <label className="search">Ay <input type="month" value={month} onChange={event => setMonth(event.target.value)} /></label>
        <button className="secondary" disabled={!ready} onClick={() => open('service')}>Hizmet ekle</button>
        <button className="secondary" disabled={!ready} onClick={() => open('expense')}>Gider ekle</button>
      </div></div>
      <div className="table-scroll"><table><thead><tr><th>Hasta</th><th>Tarih</th><th>Durum</th><th>Toplam</th><th>Bakiye</th></tr></thead>
        <tbody>{bills.map(item => <tr key={item.id}>
          <td><button className="name" onClick={() => { setError(''); setSelected(item.id); }}>{patients.find(patient => patient.id === item.patientId)?.name ?? 'Hasta'}</button></td>
          <td>{formatDate(item.date)}</td><td>{item.status}</td><td>{money(billTotal(item))}</td><td>{item.status === 'Teklif' ? '—' : money(billTotal(item) - paid(item))}</td>
        </tr>)}</tbody></table></div>
      {!bills.length && <p className="empty">{services.length ? 'Henüz hesap kaydı yok.' : 'Teklif hazırlamak için önce bir hizmet ekleyin.'}</p>}
    </section>
    <section className="panel clinical billing-catalog">
      <h2>Hizmet kataloğu</h2>
      {services.map(item => <article key={item.id}><strong>{item.name}</strong><span>{money(item.cents)}</span></article>)}
      {!services.length && <p>Hizmet kaydı bulunamadı.</p>}
      <h2>Aylık giderler</h2>
      {expenses.filter(item => item.date.startsWith(month)).map((item, index) => <article key={index}><div><strong>{item.note}</strong><p>{formatDate(item.date)}</p></div><span>{money(item.cents)}</span></article>)}
    </section>
    {bill && !mode && <Modal title={bill.status} close={() => setSelected(undefined)}>
      <div className="vaccine-print billing-print"><h2>VetKlinik · {bill.status}</h2><p>{patients.find(patient => patient.id === bill.patientId)?.name ?? 'Hasta'} · {formatDate(bill.date)}</p>
      {bill.lines.map((line, index) => <div key={index} className="history">{line.name} · {line.quantity} × {money(line.cents)}</div>)}
      <p><strong>Toplam:</strong> {money(billTotal(bill))}</p>
      {bill.status === 'Hizmet dökümü' && <><p><strong>Bakiye:</strong> {money(balance)}</p>
        {balance < 0 && <p role="status">Fazla tahsilat kaydı var. Hareketleri kontrol edin.</p>}
        {payments.filter(payment => payment.billId === bill.id).map((payment, index) => <div key={index} className="history">{formatDate(payment.date)} · {payment.method} · {money(payment.cents)}</div>)}</>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="form-actions"><button className="secondary" onClick={() => window.print()}><Printer size={16} /> Yazdır / PDF kaydet</button>{bill.status === 'Teklif'
        ? <button className="primary" disabled={busy} onClick={() => void approve(bill)}>Hizmet dökümüne dönüştür</button>
        : balance > 0 && <button className="primary" onClick={() => open('payment')}>Tahsilat ekle</button>}</div>
    </Modal>}
    {mode && <Modal title={{ service: 'Yeni hizmet', bill: 'Yeni teklif', expense: 'Yeni gider', payment: 'Tahsilat kaydı' }[mode]} close={() => { if (!busy) open(undefined); }}>
      <form className="form" onSubmit={submit}>
        {mode === 'bill' ? <>
          <label>Hasta<select name="patient" required>{patients.map(patient => <option key={patient.id} value={patient.id}>{patient.name} · {patient.owner}</option>)}</select></label>
          {dataRows.map(index => <div key={index} className="form-grid"><label>Hizmet {index + 1}<select name={'service' + index} required>
            {services.map(service => <option key={service.id} value={service.id}>{service.name} · {money(service.cents)}</option>)}</select></label>
            <label>Adet {index + 1}<input type="number" name={'qty' + index} min="1" max="999" defaultValue="1" required /></label></div>)}
          <button className="secondary" type="button" disabled={dataRows.length >= 8} onClick={() => setDataRows([...dataRows, dataRows.length])}>Satır ekle</button>
        </> : <>
          {mode !== 'payment' && <label>{mode === 'service' ? 'Hizmet adı' : 'Açıklama'}<input name="name" maxLength={120} required /></label>}
          <label>Tutar (TL)<input name="amount" type="number" min={mode === 'service' ? '0' : '.01'} max={mode === 'payment' ? balance / 100 : 1000000} step=".01" required /></label>
        </>}
        {mode !== 'service' && <label>Tarih<input name="date" type="date" defaultValue={today()} max={today()} required /></label>}
        {mode === 'payment' && <label>Ödeme yöntemi<select name="method">{methods.map(method => <option key={method}>{method}</option>)}</select></label>}
        {error && <p role="alert">{error}</p>}
        <div className="form-actions"><button className="secondary" type="button" disabled={busy} onClick={() => open(undefined)}>Vazgeç</button><button className="primary" disabled={busy}>Kaydet</button></div>
      </form>
    </Modal>}
  </>;
}
export const billingModule: ClinicModule = { id: 'billing', name: 'Hizmet ve tahsilat', icon: Banknote, Screen: Billing };
