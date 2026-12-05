import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate, today } from '../../model';
import type { Entry, Patient } from '../../model';
import { careKinds } from './model';
import type { ReminderEvent } from './model';

type Props = {
  day?: string;
  selectDay: (date?: string) => void;
  reminders: ({ id: string } & ReminderEvent)[];
  entries: Entry[];
  patients: Patient[];
};
const title = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekdays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

const monthStart = (date: string) => new Date(date.slice(0, 7) + '-01T00:00:00Z');

export function CareCalendar({ day, selectDay, reminders, entries, patients }: Props) {
  const [browseMonth, setBrowseMonth] = useState(today);
  const month = monthStart(day ?? browseMonth);
  const year = month.getUTCFullYear();
  const monthNumber = month.getUTCMonth();
  const offset = (month.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, monthNumber + 1, 0)).getUTCDate();
  const actual = entries.filter(entry => careKinds.some(kind => kind === entry.kind));
  const counts = new Map<string, number>();
  for (const date of [...reminders.map(event => event.value.dueDate), ...actual.map(entry => entry.date)]) {
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }

  function changeMonth(step: number) {
    setBrowseMonth(new Date(Date.UTC(year, monthNumber + step, 1)).toISOString().slice(0, 10));
    selectDay(undefined);
  }

  return <section className="panel care-calendar" aria-label="Aylık bakım takvimi">
    <div className="panel-head"><h2>{title.format(month)}</h2><div className="tools">
      {day && <button className="secondary" onClick={() => { setBrowseMonth(day); selectDay(undefined); }}>Tüm tarihler</button>}
      <button className="icon-button outline" aria-label="Önceki ay" onClick={() => changeMonth(-1)}><ChevronLeft size={17} /></button>
      <button className="icon-button outline" aria-label="Sonraki ay" onClick={() => changeMonth(1)}><ChevronRight size={17} /></button>
    </div></div>
    <div className="calendar-grid">
      {weekdays.map(label => <span className="calendar-weekday" key={label}>{label}</span>)}
      {Array.from({ length: offset }, (_, index) => <span key={'empty-' + index} />)}
      {Array.from({ length: days }, (_, index) => {
        const date = new Date(Date.UTC(year, monthNumber, index + 1)).toISOString().slice(0, 10);
        const count = counts.get(date) ?? 0;
        return <button key={date} aria-pressed={date === day} aria-current={date === today() ? 'date' : undefined}
          aria-label={formatDate(date) + (count ? ', ' + count + ' uygulama' : '')} onClick={() => selectDay(date)}>
          {index + 1}{count > 0 && <span className="tag">{count}</span>}
        </button>;
      })}
    </div>
    {day && <div className="calendar-recorded">
      <h3>Kaydedilen uygulamalar</h3>
      {actual.filter(entry => entry.date === day).map(entry => <p key={entry.id}>{patients.find(patient => patient.id === entry.patientId)?.name ?? 'Hasta'} · {entry.kind} · {entry.note}</p>)}
      {!actual.some(entry => entry.date === day) && <p>Bu gün için uygulanmış kayıt yok.</p>}
    </div>}
  </section>;
}
