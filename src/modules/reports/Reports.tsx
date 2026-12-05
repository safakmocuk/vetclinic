import { useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import { today } from '../../model';
import { appointments } from '../appointments/model';
import { billingRecords, money } from '../billing/model';

function Reports({ events }: ModuleContext) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const { payments, expenses } = billingRecords(events);
  const visits = appointments(events).filter(item => item.date.startsWith(month));
  const groups = new Map<string, { scheduled: number; completed: number; cancelled: number; minutes: number }>();
  for (const visit of visits) {
    const data = groups.get(visit.doctor) ?? { scheduled: 0, completed: 0, cancelled: 0, minutes: 0 };
    data.scheduled++;
    if (visit.stage === 'Tamamlandı') { data.completed++; data.minutes += visit.duration; }
    if (visit.stage === 'İptal') data.cancelled++;
    groups.set(visit.doctor, data);
  }
  const income = payments.filter(item => item.date.startsWith(month)).reduce((total, item) => total + item.cents, 0);
  const outgo = expenses.filter(item => item.date.startsWith(month)).reduce((total, item) => total + item.cents, 0);
  const columns = ['Hekim', 'Randevu', 'Tamamlanan', 'İptal', 'Tamamlanan süre (dk)'];
  const rows = [...groups].map(([name, data]) => [name, data.scheduled, data.completed, data.cancelled, data.minutes]);
  function exportCsv() {
    const quote = (input: string | number) => {
      const value = String(input);
      return '"' + (/^[=+\-@\t\r\n]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"';
    };
    const data = [['Dönem', month], ['Tahsilat (TL)', income / 100], ['Gider (TL)', outgo / 100], columns, ...rows];
    const url = URL.createObjectURL(new Blob(['\ufeff' + data.map(row => row.map(quote).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'klinik-raporu-' + month + '.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <>
    <div className="page-heading"><div><h1>Klinik raporları</h1><p>Aylık tahsilat, gider ve hekim bazında randevu sonuçları.</p></div>
      <button className="secondary" onClick={exportCsv}><Download size={16} /> CSV indir</button></div>
    <div className="stats">
      <article className="stat"><div><p>Tahsilat</p><strong>{money(income)}</strong></div></article>
      <article className="stat"><div><p>Gider</p><strong>{money(outgo)}</strong></div></article>
      <article className="stat"><div><p>Randevu</p><strong>{visits.length}</strong></div></article>
    </div>
    <section className="panel"><div className="panel-head"><h2>Hekim performansı</h2>
      <label className="search">Dönem <input type="month" value={month} onChange={event => { if (event.target.value) setMonth(event.target.value); }} /></label></div>
      <div className="table-scroll"><table><thead><tr>{columns.map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.map(([name, ...numbers]) => <tr key={name}><td>{name}</td>{numbers.map((number, index) => <td key={index}>{number}</td>)}</tr>)}</tbody></table></div>
      {!rows.length && <p className="empty">Bu dönemde kayıtlı randevu yok.</p>}
    </section>
  </>;
}

export const reportsModule: ClinicModule = { id: 'reports', name: 'Klinik raporları', icon: BarChart3, Screen: Reports };
