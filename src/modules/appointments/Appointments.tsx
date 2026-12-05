import { useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, UserPlus } from 'lucide-react';
import { Modal } from '../../core/Modal';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import { formatDate, records, today } from '../../model';
import type { Patient } from '../../model';
import { appointments, blocked, clockTime, overlaps, stages } from './model';
import type { Appointment, ScheduleBlock } from './model';

const shift = (date: string, days: number) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
const boardStages = stages.slice(0, 4);

function AppointmentForm({ patients, day, previous, walkIn, save, close }: {
  patients: Patient[]; day: string; previous?: Appointment; walkIn: boolean;
  save: (value: Appointment[]) => Promise<void>; close: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const get = (name: string) => String(data.get(name) ?? '').trim();
    const [hour, minute] = get('start').split(':').map(Number);
    const value: Appointment = {
      id: previous?.id ?? crypto.randomUUID(), patientId: get('patient'), date: walkIn ? today() : get('date'),
      start: hour * 60 + minute, duration: Number(get('duration')), doctor: get('doctor'), room: get('room'),
      reason: get('reason'), stage: previous?.stage ?? (walkIn ? 'Geldi' : 'Planlandı'), walkIn,
    };
    if (!value.doctor || !value.room || !value.reason || !Number.isInteger(value.start) || value.start + value.duration > 1440) {
      setError('Hekim, oda, başvuru nedeni ve aynı gün içinde biten bir saat aralığı girin.');
      return;
    }
    setBusy(true);
    setError('');
    const repeat = previous || walkIn ? 1 : Number(get('repeat'));
    const series = Array.from({ length: repeat }, (_, index) => ({
      ...value, date: shift(value.date, index * 7), id: index === 0 ? value.id : crypto.randomUUID(),
    }));
    try { await save(series); close(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Randevu kaydedilemedi.'); }
    finally { setBusy(false); }
  }
  const now = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).format(new Date());
  return <Modal title={previous ? 'Randevu düzenle' : walkIn ? 'Randevusuz hasta kabulü' : 'Yeni randevu'} close={() => { if (!busy) close(); }}>
    <form className="form" onSubmit={submit}>
      <label>Hasta<select name="patient" defaultValue={previous?.patientId} required>{patients.map(patient => <option key={patient.id} value={patient.id}>{patient.name} · {patient.owner}</option>)}</select></label>
      <div className="form-grid">
        <label>Tarih<input type="date" name="date" defaultValue={walkIn ? today() : previous?.date ?? day} disabled={walkIn} required /></label>
        <label>Saat<input type="time" name="start" defaultValue={previous ? clockTime(previous.start) : walkIn ? now : '09:00'} required /></label>
        <label>Süre (dakika)<input type="number" name="duration" min="5" max="480" defaultValue={previous?.duration ?? 30} required /></label>
        <label>Hekim<input name="doctor" maxLength={100} defaultValue={previous?.doctor} required /></label>
        <label>Oda<input name="room" maxLength={80} defaultValue={previous?.room} required /></label>
      </div>
      {!previous && !walkIn && <label>Haftalık tekrar sayısı (ilk kayıt dahil)<input name="repeat" type="number" min="1" max="12" step="1" defaultValue="1" required /></label>}
      <label>Başvuru nedeni<textarea name="reason" maxLength={500} defaultValue={previous?.reason} required /></label>
      {error && <p role="alert">{error}</p>}
      <div className="form-actions"><button type="button" className="secondary" disabled={busy} onClick={close}>Vazgeç</button><button className="primary" disabled={busy}>Kaydet</button></div>
    </form>
  </Modal>;
}

function BlockForm({ day, save, close }: { day: string; save: (block: ScheduleBlock) => Promise<void>; close: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '').trim();
    const [hours, minutes] = read('start').split(':').map(Number);
    const block = { doctor: read('doctor'), room: read('room'), reason: read('reason'),
      date: read('date'), start: hours * 60 + minutes, duration: Number(read('duration')) };
    if ((!block.doctor && !block.room) || !block.reason || block.start + block.duration > 1440) {
      setError('En az bir hekim veya oda, neden ve geçerli bir saat aralığı girin.'); return;
    }
    setBusy(true); setError('');
    try { await save(block); close(); }
    catch (error) { setError(error instanceof Error ? error.message : 'Zaman bloğu kaydedilemedi.'); }
    finally { setBusy(false); }
  }
  return <Modal title="Kapalı zaman ekle" close={() => { if (!busy) close(); }}>
    <form className="form" onSubmit={submit}>
      <div className="form-grid"><label>Tarih<input name="date" type="date" defaultValue={day} required /></label>
      <label>Saat<input name="start" type="time" defaultValue="09:00" required /></label>
      <label>Süre (dakika)<input name="duration" type="number" min="5" max="1440" defaultValue="30" required /></label>
      <label>Hekim<input name="doctor" maxLength={100} /></label><label>Oda<input name="room" maxLength={80} /></label></div>
      <label>Neden<input name="reason" maxLength={500} required /></label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>Kaydet</button>
    </form>
  </Modal>;
}

function AppointmentScreen({ events, ready, persist }: ModuleContext) {
  const [day, setDay] = useState(today);
  const [week, setWeek] = useState(false);
  const [board, setBoard] = useState(false);
  const [form, setForm] = useState<{ walkIn: boolean; previous?: Appointment }>();
  const [blockForm, setBlockForm] = useState(false);
  const [doctor, setDoctor] = useState('');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const { patients, entries } = records(events);
  const all = appointments(events);
  const blocks = events.filter(event => event.type === 'schedule-block');
  const period = Array.from({ length: week && !board ? 7 : 1 }, (_, index) => shift(day, index));
  const visible = all.filter(item => period.includes(item.date) && (!doctor || item.doctor === doctor));
  const names = new Map(patients.map(patient => [patient.id, patient.name]));

  async function save(series: Appointment[]) {
    const conflict = series.find(value => all.some(item => overlaps(item, value)));
    if (conflict) throw new Error(formatDate(conflict.date) + ' tarihinde bu saat aralığında hekim veya oda dolu.');
    if (series.some(value => blocks.some(event => blocked(value, event.value)))) {
      throw new Error('Hekim veya oda seçilen saatlerde kapalı.');
    }
    await persist(series.map(value => ({ type: 'appointment', id: crypto.randomUUID(), time: Date.now(), value })));
  }
  async function advance(item: Appointment, stage: Appointment['stage']) {
    if (updating) return;
    setUpdating(true);
    setError('');
    try { await save([{ ...item, stage }]); }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Durum güncellenemedi.'); }
    finally { setUpdating(false); }
  }
  function row(item: Appointment) {
    const next = boardStages[boardStages.indexOf(item.stage) + 1];
    return <div className="appointment-card" key={item.id}>
      <strong>{names.get(item.patientId) ?? 'Hasta'}</strong>
      <small>{clockTime(item.start)}–{clockTime(item.start + item.duration)} · {item.doctor} · {item.room}</small>
      <p>{item.reason}</p><span className="tag">{item.stage}</span>{item.walkIn && <span className="tag">Randevusuz</span>}
      {(all.some(other => overlaps(other, item)) || blocks.some(event => blocked(item, event.value))) && <p role="status">Hekim veya oda çakışması</p>}
      {item.stage !== 'İptal' && item.stage !== 'Tamamlandı' && <div className="appointment-actions">
        {next && <button className="secondary" disabled={updating} onClick={() => void advance(item, next)}>{next} olarak işaretle</button>}
        <button className="secondary" onClick={() => setForm({ walkIn: item.walkIn, previous: item })}>Düzenle</button>
        <button className="secondary" disabled={updating} onClick={() => void advance(item, 'İptal')}>İptal et</button>
      </div>}
    </div>;
  }
  return <>
    <div className="page-heading"><div><h1>Randevular</h1><p>Hekim ve oda takvimi ile hasta kabulünü yönetin.</p></div>
      <div className="tools"><button className="secondary" disabled={!ready || !patients.length} onClick={() => setForm({ walkIn: true })}><UserPlus size={16} /> Randevusuz kabul</button>
      <button className="primary" disabled={!ready || !patients.length} onClick={() => setForm({ walkIn: false })}><Plus size={16} /> Yeni randevu</button></div></div>
    <section className="panel appointment-panel">
      <div className="panel-head"><h2>{formatDate(day)}{period.length > 1 && ' – ' + formatDate(period.at(-1)!)}</h2><div className="tools">
        <button className="icon-button outline" aria-label="Önceki dönem" onClick={() => setDay(shift(day, -period.length))}><ChevronLeft size={17} /></button>
        <button className="icon-button outline" aria-label="Sonraki dönem" onClick={() => setDay(shift(day, period.length))}><ChevronRight size={17} /></button>
        <button className="secondary" disabled={!ready} onClick={() => setBlockForm(true)}>Kapalı zaman</button>
        <button className="secondary" aria-pressed={!board && !week} onClick={() => { setWeek(false); setBoard(false); }}>Gün</button>
        <button className="secondary" aria-pressed={!board && week} onClick={() => { setWeek(true); setBoard(false); }}>Hafta</button>
        <button className="secondary" aria-pressed={board} onClick={() => { setBoard(true); setDay(today()); }}>Kabul panosu</button>
        <label className="filter"><select aria-label="Hekim filtresi" value={doctor} onChange={event => setDoctor(event.target.value)}>
          <option value="">Tüm hekimler</option>{[...new Set(all.map(item => item.doctor))].sort().map(item => <option key={item}>{item}</option>)}
        </select></label>
      </div></div>
      {error && <p className="empty" role="alert">{error}</p>}
      <div className={board || week ? 'appointment-columns' : 'appointment-day'}>
        {board ? boardStages.map(stage => <section key={stage}><h3>{stage}</h3>{visible.filter(item => item.stage === stage).map(row)}</section>) :
          period.map(date => <section key={date}><h3>{formatDate(date)}</h3>{visible.filter(item => item.date === date).map(row)}
            {!doctor && entries.filter(entry => entry.kind === 'Randevu' && entry.date === date).map(entry =>
              <div className="appointment-card" key={entry.id}><strong>{names.get(entry.patientId) ?? 'Hasta'}</strong><p>{entry.note}</p><small>Saat bilgisi belirtilmemiş</small></div>)}
            {blocks.filter(event => event.value.date === date && (!doctor || !event.value.doctor || event.value.doctor === doctor)).map(({ id, value }) =>
              <div className="appointment-card" key={id}><strong>Kapalı · {clockTime(value.start)}–{clockTime(value.start + value.duration)}</strong><p>{value.reason} · {[value.doctor, value.room].filter(Boolean).join(' · ')}</p></div>)}
            {!blocks.some(event => event.value.date === date) && !visible.some(item => item.date === date) && !entries.some(item => item.kind === 'Randevu' && item.date === date && !doctor) && <p className="empty">Randevu yok.</p>}
          </section>)}
      </div>
    </section>
    {blockForm && <BlockForm day={day} close={() => setBlockForm(false)} save={async value => {
      if (all.some(item => blocked(item, value))) throw new Error('Bu saat aralığında mevcut randevu var.');
      await persist({ type: 'schedule-block', value, id: crypto.randomUUID(), time: Date.now() });
      setDay(value.date);
    }} />}
    {form && <AppointmentForm patients={patients} day={day} previous={form.previous} walkIn={form.walkIn} close={() => setForm(undefined)}
      save={async series => { await save(series); setDay(series[0].date); }} />}
  </>;
}
export const appointmentModule: ClinicModule = { id: 'appointments', name: 'Randevular', icon: CalendarDays, Screen: AppointmentScreen };
