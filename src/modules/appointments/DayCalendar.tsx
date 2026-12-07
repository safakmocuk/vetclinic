import type { CSSProperties } from 'react';
import { CalendarDays, Clock3, Plus } from 'lucide-react';
import { formatDate } from '../../model';
import type { Patient } from '../../model';
import { clockTime } from './model';
import type { Appointment, ScheduleBlock } from './model';

export const stageClass: Record<Appointment['stage'], string> = {
  Planlandı: 'planned', Geldi: 'arrived', Muayenede: 'examining', Tamamlandı: 'completed', İptal: 'cancelled',
};

type CalendarProps = {
  day: string;
  doctors: string[];
  scheduled: Appointment[];
  blocks: ScheduleBlock[];
  patients: Map<string, Patient>;
  canAdd: boolean;
  open: (appointment: Appointment) => void;
  add: (start: number, doctor?: string) => void;
};

export function DayCalendar({ day, doctors, scheduled, blocks, patients, canAdd, open, add }: CalendarProps) {
  const firstHour = Math.min(8, ...scheduled.map(item => Math.floor(item.start / 60)), ...blocks.map(item => Math.floor(item.start / 60)));
  const lastHour = Math.max(18, ...scheduled.map(item => Math.ceil((item.start + item.duration) / 60)), ...blocks.map(item => Math.ceil((item.start + item.duration) / 60)));
  const hours = Array.from({ length: lastHour - firstHour }, (_, index) => (firstHour + index) * 60);
  const lanes = doctors.length ? doctors : [''];
  const style = { '--lanes': lanes.length, '--hours': hours.length } as CSSProperties;
  const position = (start: number, duration: number) => ({
    top: (start / 60 - firstHour) / hours.length * 100 + '%',
    height: duration / 60 / hours.length * 100 + '%',
  });
  return <div className="schedule-scroll" aria-label="Günlük saat çizelgesi">
    <div className="schedule-grid" style={style}>
      <div className="schedule-label"><Clock3 size={16} /></div>
      {lanes.map(doctor => <div key={doctor} className="schedule-doctor">{doctor || 'Hekim seçilmedi'}</div>)}
      <div className="schedule-hours">{hours.map(hour => <time key={hour}>{clockTime(hour)}</time>)}</div>
      {lanes.map(doctor => <div className="schedule-lane" key={doctor}>
        <div className="schedule-slots">
          {hours.flatMap(hour => [hour, hour + 30]).map(minute => <button type="button" disabled={!canAdd}
            aria-label={[formatDate(day), clockTime(minute), doctor, 'randevu ekle'].filter(Boolean).join(' · ')}
            key={minute} onClick={() => add(minute, doctor || undefined)}><Plus size={14} /></button>)}
        </div>
        {blocks.filter(block => block.doctor ? block.doctor === doctor : lanes.length === 1).map((block, index) =>
          <div key={index} className="schedule-block" style={position(block.start, block.duration)} title={block.reason}>
            Kapalı{block.room && ' · ' + block.room}
          </div>)}
        {scheduled.filter(item => item.doctor === doctor).map(item => {
          const pet = patients.get(item.patientId);
          return <button key={item.id} className={'schedule-event ' + stageClass[item.stage]} style={position(item.start, item.duration)}
            aria-label={[(pet?.name ?? 'Hasta'), item.reason, clockTime(item.start), item.stage].join(' · ')}
            onClick={() => open(item)}>
            <span><time>{clockTime(item.start)}</time><strong>{pet?.name ?? 'Hasta'}{pet?.species && ' · ' + pet.species}</strong></span>
            <small>{item.reason}</small>
          </button>;
        })}
      </div>)}
    </div>
  </div>;
}

export function Upcoming({ items, patients, open }: {
  items: Appointment[]; patients: Map<string, Patient>; open: (item: Appointment) => void;
}) {
  return <aside className="panel schedule-upcoming">
    <div className="schedule-upcoming-title"><CalendarDays size={18} /><h2>Yaklaşan randevular</h2></div>
    {items.map(item => <button key={item.id} className={'schedule-preview ' + stageClass[item.stage]} onClick={() => open(item)}>
      <span className="schedule-preview-time"><time>{clockTime(item.start)}</time><span className="schedule-status">{item.stage}</span></span>
      <strong>{patients.get(item.patientId)?.name ?? 'Hasta'}</strong><small>{item.reason}</small>
      <small>{formatDate(item.date)} · {item.doctor}</small>
    </button>)}
    {!items.length && <p className="empty">Yaklaşan randevu yok.</p>}
  </aside>;
}

const weekdayLabels = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export function MonthCalendar({ date, items, choose }: {
  date: string; items: Appointment[]; choose: (date: string) => void;
}) {
  const [year, month] = date.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const totals = new Map<string, number>();
  for (const item of items) {
    if (item.stage !== 'İptal') totals.set(item.date, (totals.get(item.date) ?? 0) + 1);
  }
  return <div className="calendar-grid schedule-month" aria-label="Aylık randevu takvimi">
    {weekdayLabels.map(label => <span className="calendar-weekday" key={label}>{label}</span>)}
    {Array.from({ length: offset }, (_, index) => <span key={'empty-' + index} />)}
    {Array.from({ length: days }, (_, index) => {
      const value = new Date(Date.UTC(year, month - 1, index + 1)).toISOString().slice(0, 10);
      const count = totals.get(value) ?? 0;
      return <button type="button" key={value} aria-label={formatDate(value) + ' · ' + count + ' randevu'} aria-pressed={value === date}
        onClick={() => choose(value)}>{index + 1}{count > 0 && <span className="tag">{count}</span>}</button>;
    })}
  </div>;
}
