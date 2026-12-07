import { useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarDays, CircleCheck, Clock3, DoorOpen, ChevronLeft, ChevronRight, List, Plus, Search, UserPlus } from 'lucide-react';
import { Modal } from '../../core/Modal';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import { formatDate, records, today } from '../../model';
import type { Patient } from '../../model';
import { appointments, blocked, clockTime, overlaps, stages } from './model';
import { DayCalendar, MonthCalendar, stageClass, Upcoming } from './DayCalendar';
import type { Event } from '../../model';
import type { Appointment, ScheduleBlock } from './model';

const shift = (date: string, days: number) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
const boardStages = stages.slice(0, 4);
const monthLabel = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'full', timeZone: 'UTC' });
type Slot = { start: number; doctor?: string };

function AppointmentForm({ patients, day, previous, slot, walkIn, save, close }: {
  patients: Patient[]; day: string; previous?: Appointment; slot?: Slot; walkIn: boolean;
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
        <label>Saat<input type="time" name="start" defaultValue={previous ? clockTime(previous.start) : walkIn ? now : slot ? clockTime(slot.start) : '09:00'} required /></label>
        <label>Süre (dakika)<input type="number" name="duration" min="5" max="480" defaultValue={previous?.duration ?? 30} required /></label>
        <label>Hekim<input name="doctor" maxLength={100} defaultValue={previous?.doctor ?? slot?.doctor} required /></label>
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
  const [view, setView] = useState<'day' | 'week' | 'month' | 'board'>('day');
  const week = view === 'week';
  const board = view === 'board';
  const [form, setForm] = useState<{ walkIn: boolean; previous?: Appointment; slot?: Slot }>();
  const [previewId, setPreviewId] = useState<string>();
  const [upcomingOpen, setUpcomingOpen] = useState(true);
  const [term, setTerm] = useState('');
  const [blockForm, setBlockForm] = useState(false);
  const [doctor, setDoctor] = useState('');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const { patients, entries } = records(events);
  const all = appointments(events);
  const blocks = events.filter(event => event.type === 'schedule-block');
  const period = Array.from({ length: week && !board ? 7 : 1 }, (_, index) => shift(day, index));
  const pets = new Map(patients.map(patient => [patient.id, patient]));
  const doctors = [...new Set([...all.map(item => item.doctor), ...blocks.map(event => event.value.doctor)].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'tr'));
  const search = term.trim().toLocaleLowerCase('tr');
  const matching = all.filter(item => {
    const pet = pets.get(item.patientId);
    return (!doctor || item.doctor === doctor) &&
      [pet?.name, pet?.owner, pet?.chip, item.reason, item.stage].join(' ').toLocaleLowerCase('tr').includes(search);
  });
  const visible = matching.filter(item => period.includes(item.date));
  const upcoming = matching.filter(item => item.date >= today() && item.stage !== 'Tamamlandı' && item.stage !== 'İptal').slice(0, 5);
  const preview = all.find(item => item.id === previewId);
  const daily = view === 'day';

  function movePeriod(step: number) {
    if (view === 'month') {
      const [year, month] = day.split('-').map(Number);
      setDay(new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 10));
    } else setDay(shift(day, step * period.length));
  }
  const legacyToday = entries.filter(entry => entry.kind === 'Randevu' && entry.date === day && !doctor
    && [pets.get(entry.patientId)?.name, entry.note].join(' ').toLocaleLowerCase('tr').includes(search));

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
      <strong>{pets.get(item.patientId)?.name ?? 'Hasta'}</strong>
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
    <div className="page-heading"><div><h1>Randevu takvimi</h1><p>Hekimlerin programını görün ve bir saat seçerek randevu oluşturun.</p></div>
      <div className="tools"><button className="secondary" disabled={!ready || !patients.length} onClick={() => setForm({ walkIn: true })}><UserPlus size={16} /> Randevusuz kabul</button>
      <button className="primary" disabled={!ready || !patients.length} onClick={() => setForm({ walkIn: false })}><Plus size={16} /> Yeni randevu</button></div></div>
    <div className="schedule-summary" aria-label="Seçilen günün özeti">
      {[
        { label: 'Planlanan', count: all.filter(item => item.date === day && item.stage === 'Planlandı').length, icon: CalendarDays, tone: 'planned' },
        { label: 'Klinikte', count: all.filter(item => item.date === day && (item.stage === 'Geldi' || item.stage === 'Muayenede')).length, icon: Clock3, tone: 'arrived' },
        { label: 'Tamamlanan', count: all.filter(item => item.date === day && item.stage === 'Tamamlandı').length, icon: CircleCheck, tone: 'completed' },
        { label: 'Kapalı zaman', count: blocks.filter(item => item.value.date === day).length, icon: DoorOpen, tone: 'unavailable' },
      ].map(({ label, count, icon: Icon, tone }) => <div className={'schedule-summary-item ' + tone} key={label}>
        <span className="schedule-summary-icon"><Icon size={19} /></span><div><span>{label}</span><strong>{count}</strong></div>
      </div>)}
    </div>
    <div className={'schedule-layout' + (daily && upcomingOpen ? ' with-upcoming' : '')}>
    {daily && upcomingOpen && <Upcoming items={upcoming} patients={pets} open={item => setPreviewId(item.id)} />}
    <section className="panel appointment-panel">
      <div className="panel-head"><h2>{(view === 'month' ? monthLabel : fullDate).format(new Date(day + 'T00:00:00Z'))}{period.length > 1 && ' – ' + formatDate(period.at(-1)!)}</h2><div className="tools">
        <button className="icon-button outline" aria-label="Önceki dönem" onClick={() => movePeriod(-1)}><ChevronLeft size={17} /></button>
        <button className="icon-button outline" aria-label="Sonraki dönem" onClick={() => movePeriod(1)}><ChevronRight size={17} /></button>
        <button className="secondary" disabled={!ready} onClick={() => setBlockForm(true)}>Kapalı zaman</button>
        <button className="secondary" aria-pressed={daily} onClick={() => setView('day')}>Gün</button>
        <button className="secondary" aria-pressed={week} onClick={() => setView('week')}>Hafta</button>
        <button className="secondary" aria-pressed={view === 'month'} onClick={() => setView('month')}>Ay</button>
        <button className="secondary" aria-pressed={board} onClick={() => { setView('board'); setDay(today()); }}>Kabul panosu</button>
      </div></div>
      <div className="schedule-filters">
        <button className="secondary" onClick={() => setDay(today())}>Bugün</button>
        <label className="schedule-date"><span className="sr-only">Takvim tarihi</span><input type="date" value={day} onChange={event => { if (event.target.value) setDay(event.target.value); }} /></label>
        <label className="filter"><select aria-label="Hekim filtresi" value={doctor} onChange={event => setDoctor(event.target.value)}>
          <option value="">Tüm hekimler</option>{doctors.map(item => <option key={item}>{item}</option>)}
        </select></label>
        <label className="search"><Search size={16} /><input aria-label="Randevu ara" placeholder="Hasta adı, mikroçip, durum…" value={term} onChange={event => setTerm(event.target.value)} /></label>
        {daily && <button className="secondary schedule-toggle" aria-expanded={upcomingOpen} onClick={() => setUpcomingOpen(!upcomingOpen)}><List size={16} /> {upcomingOpen ? 'Listeyi gizle' : 'Yaklaşanlar'}</button>}
      </div>
      {error && <p className="empty" role="alert">{error}</p>}
      {view === 'month' ? <MonthCalendar date={day} items={matching} choose={date => { setDay(date); setView('day'); }} /> : daily ? <>
        <div className="schedule-legend" aria-label="Randevu durumları">
          {stages.map(stage => <span key={stage} className={stageClass[stage]}><i />{stage}</span>)}
          <span className="unavailable"><i />Kapalı</span>
        </div>
        <DayCalendar day={day} doctors={doctor ? [doctor] : doctors} scheduled={visible}
          blocks={blocks.filter(event => event.value.date === day).map(event => event.value)}
          patients={pets} canAdd={ready && !!patients.length} open={item => setPreviewId(item.id)}
          add={(start, selectedDoctor) => setForm({ walkIn: false, slot: { start, doctor: selectedDoctor } })} />
        {!!legacyToday.length && <div className="appointment-day"><h3>Saati belirtilmemiş randevular</h3>
          {legacyToday.map(entry => <div key={entry.id} className="appointment-card"><strong>{pets.get(entry.patientId)?.name ?? 'Hasta'}</strong><p>{entry.note}</p></div>)}
        </div>}
      </> : <div className={board || week ? 'appointment-columns' : 'appointment-day'}>
        {board ? boardStages.map(stage => <section key={stage}><h3>{stage}</h3>{visible.filter(item => item.stage === stage).map(row)}</section>) :
          period.map(date => <section key={date}><h3>{formatDate(date)}</h3>{visible.filter(item => item.date === date).map(row)}
            {!doctor && entries.filter(entry => entry.kind === 'Randevu' && entry.date === date).map(entry =>
              <div className="appointment-card" key={entry.id}><strong>{pets.get(entry.patientId)?.name ?? 'Hasta'}</strong><p>{entry.note}</p><small>Saat bilgisi belirtilmemiş</small></div>)}
            {blocks.filter(event => event.value.date === date && (!doctor || !event.value.doctor || event.value.doctor === doctor)).map(({ id, value }) =>
              <div className="appointment-card" key={id}><strong>Kapalı · {clockTime(value.start)}–{clockTime(value.start + value.duration)}</strong><p>{value.reason} · {[value.doctor, value.room].filter(Boolean).join(' · ')}</p></div>)}
            {!blocks.some(event => event.value.date === date) && !visible.some(item => item.date === date) && !entries.some(item => item.kind === 'Randevu' && item.date === date && !doctor) && <p className="empty">Randevu yok.</p>}
          </section>)}
      </div>}
    </section></div>
    {preview && !form && <Modal title="Randevu ayrıntıları" close={() => setPreviewId(undefined)}>
      <p>{formatDate(preview.date)}</p>{row(preview)}
    </Modal>}
    {blockForm && <BlockForm day={day} close={() => setBlockForm(false)} save={async value => {
      if (all.some(item => blocked(item, value))) throw new Error('Bu saat aralığında mevcut randevu var.');
      await persist({ type: 'schedule-block', value, id: crypto.randomUUID(), time: Date.now() });
      setDay(value.date);
    }} />}
    {form && <AppointmentForm patients={patients} day={day} previous={form.previous} slot={form.slot} walkIn={form.walkIn} close={() => setForm(undefined)}
      save={async series => { await save(series); setDay(series[0].date); }} />}
  </>;
}
const demoSchedule: Event[] = [
  ['luna', 540, 'Dr. Deniz Akın', 'Muayene A', 'Yıllık kontrol', 'Planlandı'],
  ['misket', 570, 'Dr. Selin Kaya', 'Muayene B', 'Aşı kontrolü', 'Geldi'],
  ['badem', 615, 'Dr. Burak Demir', 'Muayene C', 'Diş kontrolü', 'Planlandı'],
  ['zeytin', 660, 'Dr. Deniz Akın', 'Muayene A', 'Muayene', 'Muayenede'],
  ['paşa', 750, 'Dr. Selin Kaya', 'Muayene B', 'Rutin takip', 'Planlandı'],
  ['fistik', 810, 'Dr. Burak Demir', 'Muayene C', 'Genel kontrol', 'Planlandı'],
].map(([patientId, start, doctor, room, reason, stage], index) => {
  const id = 'demo-randevu-' + index;
  return { id, time: 0, type: 'appointment', value: {
    id, patientId: String(patientId), date: today(), start: Number(start), duration: 45,
    doctor: String(doctor), room: String(room), reason: String(reason), stage: stage as Appointment['stage'], walkIn: false,
  } };
});

export const appointmentModule: ClinicModule = {
  id: 'appointments', name: 'Randevular', icon: CalendarDays, Screen: AppointmentScreen, demoEvents: demoSchedule,
};
