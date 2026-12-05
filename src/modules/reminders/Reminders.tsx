import { useState } from 'react';
import type { FormEvent } from 'react';
import { Bell, CalendarDays, Link, Plus } from 'lucide-react';
import { Modal } from '../../core/Modal';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import { formatDate, records, today } from '../../model';
import { appointments } from '../appointments/model';
import { CareCalendar } from './CareCalendar';
import { careKinds, ownerLink } from './model';

function Reminders({ events, ready, clinicId, persist, calendar = false }: ModuleContext & { calendar?: boolean }) {
  const [day, setDay] = useState<string>();
  const [kind, setKind] = useState<typeof careKinds[number] | 'Randevu'>('Aşı');
  const [appointmentId, setAppointmentId] = useState('');
  const appointmentList = appointments(events).filter(item => item.date >= today() && ['Planlandı', 'Geldi'].includes(item.stage));
  const appointment = appointmentList.find(item => item.id === appointmentId) ?? appointmentList[0];
  const [scheduledDay, setScheduledDay] = useState<string>();

  const [adding, setAdding] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const { patients, entries } = records(events);
  const reminders = events.filter(event => event.type === 'vaccine-reminder')
    .filter(event => calendar ? event.value.kind !== 'Randevu' : !event.value.kind || ['Aşı', 'Randevu'].includes(event.value.kind))
    .sort((a, b) => a.value.dueDate.localeCompare(b.value.dueDate));
  const visibleReminders = day ? reminders.filter(event => event.value.dueDate === day) : reminders;
  const hasChannels = emailEnabled || pushEnabled;
  const appointmentDate = kind === 'Aşı' ? 'Aşı tarihi' : 'Uygulama tarihi';

  function openForm(date?: string) {
    setScheduledDay(date && date >= today() ? date : undefined);
    setKind(calendar ? 'İç parazit' : 'Aşı');
    setError('');
    setEmailEnabled(false);
    setPushEnabled(false);
    setAdding(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '').trim();
    const dueDate = kind === 'Randevu' ? appointment?.date ?? '' : read('dueDate');
    const sendOn = hasChannels ? read('sendOn') : '';
    if (kind === 'Randevu' && !appointment) { setError('Önce bir randevu oluşturun.'); return; }
    if (kind !== 'Randevu' && !read('vaccine')) { setError('Uygulama adı gerekli.'); return; }
    if (emailEnabled && !/^[^ @]+@[^ @]+[.][^ @]+$/.test(read('email'))) {
      setError('Geçerli bir sahip e-posta adresi girin.'); return;
    }
    if (!calendar && !hasChannels) { setError('En az bir gönderim kanalı seçin.'); return; }
    if (hasChannels && (sendOn < today() || sendOn > dueDate)) {
      setError('Hatırlatma tarihi bugün veya sonrasında ve uygulama tarihinden geç olmayacak şekilde seçilmeli.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await persist({
        id: crypto.randomUUID(), time: Date.now(), type: 'vaccine-reminder',
        value: {
          patientId: kind === 'Randevu' && appointment ? appointment.patientId : read('patient'), kind,
          vaccine: kind === 'Randevu' ? 'Veteriner randevusu' : read('vaccine'),
          ...(kind === 'Randevu' && appointment ? { appointmentId: appointment.id } : {}), dueDate, sendOn,
          email: emailEnabled ? read('email') : '', push: pushEnabled, code: crypto.randomUUID(),
        },
      });
      if (calendar) setDay(dueDate);
      setAdding(false);
    } catch { setError('Hatırlatma cihazda saklanamadı.'); }
    finally { setBusy(false); }
  }

  return <>
    <div className="page-heading"><div><h1>{calendar ? 'Bakım takvimi' : 'Aşı hatırlatmaları'}</h1><p>{calendar ? 'Aşı, iç ve dış parazit uygulamalarını planlayın.' : 'Aşı ve randevular için e-posta ve mobil bildirim planlayın.'}</p></div>
      <button className="primary" disabled={!ready || !patients.length} onClick={() => openForm(day)}><Plus size={18} /> {calendar ? 'Uygulama planla' : 'Yeni hatırlatma'}</button>
    </div>
    {calendar && <CareCalendar day={day} selectDay={setDay} reminders={reminders} entries={entries} patients={patients} />}
    <section className="panel" aria-label="Hatırlatma listesi">
      <div className="panel-head"><div><h2>{day ? formatDate(day) + ' · Planlanan uygulamalar' : calendar ? 'Planlanan uygulamalar' : 'Planlanan hatırlatmalar'}</h2><p>{clinicId ? 'Sahip bağlantısı eşitleme tamamlandığında kullanılabilir.' : 'Yerel demo · Gönderim için Firebase kurulumu gerekir.'}</p></div></div>
      <div className="table-scroll"><table><thead><tr><th>Hasta</th><th>{calendar ? 'Uygulama' : 'Aşı'}</th><th>{calendar ? 'Uygulama tarihi' : 'Aşı tarihi'}</th><th>Hatırlatma tarihi</th><th>Kanal</th><th>Sahip erişimi</th></tr></thead>
      <tbody>{visibleReminders.map(({ id, value }) => <tr key={id}>
        <td>{patients.find(patient => patient.id === value.patientId)?.name ?? 'Hasta'}</td>
        <td>{calendar ? (value.kind ?? 'Aşı') + ' · ' : ''}{value.vaccine}</td><td>{formatDate(value.dueDate)}</td><td>{value.sendOn ? formatDate(value.sendOn) : '—'}</td>
        <td>{[value.email && 'E-posta', value.push && 'Mobil'].filter(Boolean).join(' + ') || '—'}</td>
        <td>{clinicId && (value.email || value.push) && <button className="secondary" onClick={() => setLink(ownerLink(clinicId, id, value.code))}><Link size={15} /> Sahip bağlantısı</button>}</td>
      </tr>)}</tbody></table></div>
      {!visibleReminders.length && <p className="empty">{patients.length ? 'Henüz hatırlatma yok.' : 'Hatırlatma oluşturmak için bir hasta kaydı ekleyin.'}</p>}
    </section>
    {adding && <Modal title={calendar ? "Uygulama planla" : "Yeni aşı hatırlatması"} close={() => { if (!busy) setAdding(false); }}>
      <form className="form" onSubmit={submit}>
        <label>{calendar ? 'Uygulama türü' : 'Hatırlatma türü'}<select name="careKind" value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
          {(calendar ? careKinds : ['Aşı', 'Randevu']).map(value => <option key={value}>{value}</option>)}
        </select></label>
        {kind === 'Randevu' ? <label>Randevu<select value={appointment?.id ?? ''} onChange={event => setAppointmentId(event.target.value)} required>
          {appointmentList.length === 0 && <option value="">Planlanmış randevu yok</option>}
          {appointmentList.map(item => <option key={item.id} value={item.id}>{formatDate(item.date)} · {patients.find(patient => patient.id === item.patientId)?.name} · {item.reason}</option>)}
        </select></label> : <>
          <label>Hasta<select name="patient" required>{patients.map(patient => <option key={patient.id} value={patient.id}>{patient.name} · {patient.owner}</option>)}</select></label>
          <label>{kind === 'Aşı' ? 'Aşı adı' : 'Uygulama adı'}<input name="vaccine" maxLength={100} required /></label>
        </>}
        <div className="form-grid">
          {kind !== 'Randevu' && <label>{appointmentDate}<input type="date" name="dueDate" min={today()} defaultValue={scheduledDay} required /></label>}
          {(!calendar || hasChannels) && <label>Hatırlatma tarihi<input type="date" name="sendOn" min={today()} defaultValue={scheduledDay} required /></label>}
        </div>
        <fieldset className="reminder-options"><legend>Gönderim kanalları</legend>
          <label><input type="checkbox" checked={emailEnabled} onChange={event => setEmailEnabled(event.target.checked)} /> Sahibin onayıyla e-posta</label>
          {emailEnabled && <label>Sahip e-postası<input name="email" type="email" maxLength={254} required /></label>}
          <label><input type="checkbox" checked={pushEnabled} onChange={event => setPushEnabled(event.target.checked)} /> Mobil bildirim</label>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="form-actions"><button type="button" className="secondary" disabled={busy} onClick={() => setAdding(false)}>Vazgeç</button><button className="primary" disabled={busy}>Kaydet</button></div>
      </form>
    </Modal>}
    {link && <Modal title="Sahip bağlantısı" close={() => setLink('')}><div className="form"><p>Bağlantıyı hasta sahibiyle paylaşın. Sahip mobil bildirim iznini cihazından verebilir ve gönderimleri durdurabilir.</p><label>Özel bağlantı<input value={link} readOnly onFocus={event => event.currentTarget.select()} /></label></div></Modal>}
  </>;
}

export const reminderModule: ClinicModule = { id: 'vaccine-reminders', name: 'Aşı hatırlatmaları', icon: Bell, Screen: Reminders };

export const careCalendarModule: ClinicModule = {
  id: 'care-calendar', name: 'Bakım takvimi', icon: CalendarDays, Screen: props => <Reminders {...props} calendar />,
};
