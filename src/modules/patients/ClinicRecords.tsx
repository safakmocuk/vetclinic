import { VaccineCard } from './VaccineCard';
import { appointments, clockTime } from '../appointments/model';
import { ClinicalHistory } from '../clinical/Clinical';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, ArrowDownToLine, Bird, Cat, ChevronDown, ChevronLeft, ChevronRight, Dog, Ellipsis, HeartPulse, PawPrint, Plus, Search, Stethoscope, Syringe, Users } from 'lucide-react';
import { Modal } from '../../core/Modal';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import { colors, demoEvents, formatDate, records, today } from '../../model';
import type { Entry, Patient, Species } from '../../model';
import { ageOf, groupOwners, ownerIdOf } from './owners';
import type { Owner } from './owners';

const pages = [
  { id: 'patients', name: 'Hasta kayıtları', icon: PawPrint },
  { id: 'owners', name: 'Hasta sahipleri', icon: Users },
  { id: 'exams', name: 'Muayeneler', icon: Stethoscope },
  { id: 'vaccines', name: 'Aşı takibi', icon: Syringe },
];
const kindByPage: Record<string, Entry['kind']> = { Muayeneler: 'Muayene', 'Aşı takibi': 'Aşı' };
const speciesList = ['Köpek', 'Kedi', 'Diğer'] as const;
const normalized = (value: string) => value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '');
const speciesIcon = { Köpek: Dog, Kedi: Cat, Diğer: Bird };

export function Avatar({ patient }: { patient: Patient }) {
  const Icon = speciesIcon[patient.species];
  return <span className={'avatar ' + patient.color}><Icon size={20} /></span>;
}

function PatientForm({ patient, owners, presetOwner, save, close }: { patient?: Patient; owners: Owner[]; presetOwner?: string; save: (value: Patient) => Promise<void>; close: () => void }) {
  const [ownerSelection, setOwnerSelection] = useState(presetOwner ?? (patient?.ownerId && patient.ownerId !== patient.id ? ownerIdOf(patient) : ''));
  const linkedOwner = owners.find(owner => owner.id === ownerSelection);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? '').trim();
    const owner = linkedOwner?.name ?? field('owner');
    if (!field('name') || !owner) { setError('Hasta adı ve sahip adı gerekli.'); return; }
    setBusy(true);
    setError('');
    try {
      const id = patient?.id ?? crypto.randomUUID();
      await save({
        id, name: field('name'), species: field('species') as Species,
        breed: field('breed'), owner, phone: linkedOwner?.phone ?? field('phone'), chip: field('chip'),
        ...(linkedOwner ? { ownerId: linkedOwner.id } : {}),
        birthDate: field('birthDate'), features: field('features'),
        date: patient?.date ?? today(), status: field('status') as Patient['status'],
        color: patient?.color ?? colors[Math.floor(Math.random() * colors.length)],
      });
    } catch { setError('Kayıt cihazda saklanamadı.'); setBusy(false); }
  }
  return <Modal title={patient ? 'Hasta bilgilerini düzenle' : 'Yeni hasta kaydı'} close={close}><form className="form" onSubmit={submit}>
    <div className="form-grid">
      <label>Hasta adı<input name="name" defaultValue={patient?.name} required maxLength={80} /></label>
      <label>Tür<select name="species" defaultValue={patient?.species ?? 'Köpek'}>{speciesList.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Irk<input name="breed" defaultValue={patient?.breed} maxLength={80} /></label>
      <label>Mikroçip numarası<input name="chip" defaultValue={patient?.chip} maxLength={30} inputMode="numeric" /></label>
      <label>Mevcut hasta sahibi<select value={ownerSelection} onChange={event => setOwnerSelection(event.target.value)}>
        <option value="">Yeni veya bağımsız sahip</option>
        {owners.map(owner => <option key={owner.id} value={owner.id}>{owner.name}{owner.phone && ' · ' + owner.phone}</option>)}
      </select></label>
      {linkedOwner ? <div className="owner-contact"><strong>{linkedOwner.name}</strong><small>{linkedOwner.phone || 'Telefon belirtilmedi'}</small></div> : <>
        <label>Hasta sahibi<input name="owner" defaultValue={patient?.owner} required maxLength={120} /></label>
        <label>Telefon<input name="phone" defaultValue={patient?.phone} type="tel" maxLength={40} /></label>
      </>}
      <label>Doğum tarihi<input name="birthDate" type="date" min="1900-01-01" max={today()} defaultValue={patient?.birthDate} /></label>
      <label>Durum<select name="status" defaultValue={patient?.status ?? 'Aktif'}><option>Aktif</option><option>Takipte</option></select></label>
    </div>
    <label>Hayvanın özellikleri<textarea name="features" rows={3} maxLength={500} placeholder="Renk, cinsiyet, ayırt edici özellikler…" defaultValue={patient?.features} /></label>
    {error && <p role="alert">{error}</p>}<div className="form-actions"><button className="secondary" type="button" onClick={close}>Vazgeç</button><button className="primary" disabled={busy}>Kaydet</button></div>
  </form></Modal>;
}

function EntryForm({ patients, patientId, kind, save, close }: {
  patients: Patient[]; patientId?: string; kind?: Entry['kind']; save: (value: Entry) => Promise<void>; close: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const note = String(data.get('note') ?? '').trim();
    if (!note) { setError('Bir kayıt notu yazın.'); return; }
    setBusy(true);
    try {
      await save({ id: crypto.randomUUID(), patientId: String(data.get('patient')), kind: String(data.get('kind')) as Entry['kind'], date: String(data.get('date')), note });
    } catch { setError('Kayıt cihazda saklanamadı.'); setBusy(false); }
  }
  return <Modal title="Klinik kaydı ekle" close={close}><form className="form" onSubmit={submit}>
    <label>Hasta<select name="patient" defaultValue={patientId} required>{patients.map(patient => <option key={patient.id} value={patient.id}>{patient.name} · {patient.owner}</option>)}</select></label>
    <div className="form-grid"><label>Kayıt türü<select name="kind" defaultValue={kind}>{['Muayene', 'Aşı', 'Randevu', 'İç parazit', 'Dış parazit'].map(value => <option key={value}>{value}</option>)}</select></label>
    <label>Tarih<input name="date" type="date" defaultValue={today()} required /></label></div>
    <label>Not<textarea name="note" rows={4} maxLength={1000} required /></label>
    {error && <p role="alert">{error}</p>}<div className="form-actions"><button type="button" className="secondary" onClick={close}>Vazgeç</button><button className="primary" disabled={busy}>Kaydet</button></div>
  </form></Modal>;
}

function ClinicRecords({ page, events, ready, persist }: ModuleContext & { page: string }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Tüm türler');
  const [number, setNumber] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [editing, setEditing] = useState<'new' | 'edit'>();
  const [certificate, setCertificate] = useState(false);
  const [adding, setAdding] = useState(false);
  const [presetOwner, setPresetOwner] = useState<string>();
  const [more, setMore] = useState(false);
  const data = records(events);
  const ownerGroups = groupOwners(data.patients);
  const patient = data.patients.find(item => item.id === selected);
  const list = page === pages[0].name;
  const owners = page === 'Hasta sahipleri';
  const matches = (item: Patient) => normalized([item.name, item.owner, item.breed, item.chip, item.phone].join(' ')).includes(normalized(query.trim()));
  const results = data.patients.filter(item => matches(item) && (!list || filter === 'Tüm türler' || item.species === filter));
  const clinical = data.entries.filter(entry => entry.kind === kindByPage[page]);
  const start = Math.min(number, Math.max(0, Math.ceil(results.length / 6) - 1)) * 6;

  function exportPatients() {
    const safe = (value: string) => '"' + (/^[=+@\-\t\r\n]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"';
    const cells = [['Hasta', 'Tür', 'Irk', 'Sahip', 'Telefon', 'Mikroçip', 'Kayıt tarihi', 'Durum'],
      ...results.map(item => [item.name, item.species, item.breed, item.owner, item.phone, item.chip, item.date, item.status])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + cells.map(row => row.map(safe).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'hasta-kayitlari.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMore(false);
  }

  const filteredOwners = ownerGroups.filter(owner => owner.pets.some(matches));
  function newPatient(owner?: string) {
    setPresetOwner(owner);
    setEditing('new');
  }

  const stats = [
    { label: 'Toplam hasta', value: data.patients.length, icon: PawPrint, color: 'green' },
    { label: 'Aktif hasta', value: data.patients.filter(item => item.status === 'Aktif').length, icon: HeartPulse, color: 'blue' },
    { label: 'Takipteki hasta', value: data.patients.filter(item => item.status === 'Takipte').length, icon: Activity, color: 'orange' },
  ];

  return <>
        <div className="page-heading"><div><h1>{page}</h1><p>{list ? 'Hasta profillerini ve klinik geçmişini tek yerden yönetin.' : owners ? 'Hasta sahiplerine ve iletişim bilgilerine ulaşın.' : 'Klinik kayıtlarını görüntüleyin ve yeni kayıt ekleyin.'}</p></div>
          <button className="primary" disabled={!ready || (!list && !owners && !data.patients.length)} onClick={() => list || owners ? newPatient() : setAdding(true)}><Plus size={18} />{list || owners ? 'Yeni hasta' : 'Yeni kayıt'}</button>
        </div>
        {list && <div className="stats">{stats.map(({label, value, icon: Icon, color}) => <article className="stat" key={label}><span className={'stat-icon ' + color}><Icon size={20} /></span><div><p>{label}</p><strong>{value}</strong></div></article>)}</div>}
        {owners ? <section className="panel" aria-label="Hasta sahibi listesi">
          <div className="panel-head"><div><h2>Hasta sahibi listesi</h2><p>{filteredOwners.length} sahip</p></div>
            <label className="search"><Search size={17} /><input aria-label="Hasta veya sahip ara" placeholder="Hasta veya sahip ara…" value={query} onChange={event => setQuery(event.target.value)} /></label>
          </div>
          {filteredOwners.map(owner => <details className="owner-group" key={owner.id}>
            <summary><Users size={18} /><span><strong>{owner.name}</strong><small>{owner.phone || 'Telefon belirtilmedi'}</small></span><span className="tag">{owner.pets.length} hayvan</span></summary>
            <div className="pet-grid">{owner.pets.map(pet => <button type="button" className="pet-card" key={pet.id} onClick={() => setSelected(pet.id)}>
              <Avatar patient={pet} /><span><strong>{pet.name}</strong><small>{[pet.species, pet.breed, ageOf(pet.birthDate)].filter(Boolean).join(' · ')}</small>
                {pet.features && <small>{pet.features}</small>}</span><ChevronRight size={16} />
            </button>)}</div>
            <button className="secondary owner-add" onClick={() => newPatient(owner.id)}><Plus size={16} /> Bu sahibe hayvan ekle</button>
          </details>)}
          {!filteredOwners.length && <p className="empty">Hasta sahibi bulunamadı.</p>}
        </section> : list ? <section className="panel" aria-label="Hasta listesi">
          <div className="panel-head"><div><h2>Hasta listesi</h2><p>{results.length} kayıt</p></div><div className="tools">
            <label className="search"><Search size={17} /><input aria-label="Hasta veya sahip ara" placeholder="Hasta veya sahip ara…" value={query} onChange={e => { setQuery(e.target.value); setNumber(0); }} /></label>
            {list && <label className="filter"><select aria-label="Türe göre filtrele" value={filter} onChange={e => { setFilter(e.target.value); setNumber(0); }}><option>Tüm türler</option>{speciesList.map(value => <option key={value}>{value}</option>)}</select><ChevronDown size={14} /></label>}
            <div className="dropdown"><button className="icon-button outline" aria-label="Liste işlemleri" aria-expanded={more} onClick={() => setMore(!more)}><Ellipsis size={19} /></button>{more && <button className="dropdown-item" onClick={exportPatients}><ArrowDownToLine size={16} /> CSV indir</button>}</div>
          </div></div>
          <div className="table-scroll"><table><thead><tr><th>Hasta adı</th><th>Hasta sahibi</th><th>Mikroçip no</th><th>Kayıt tarihi</th><th>Durum</th><th><span className="sr-only">İşlemler</span></th></tr></thead>
          <tbody>{results.slice(start, start + 6).map(item => <tr key={item.id}>
            <td><div className="identity"><Avatar patient={item} /><div><button className="name" onClick={() => setSelected(item.id)}>{item.name}</button><small>{item.species}{item.breed && ' · ' + item.breed}</small></div></div></td>
            <td>{item.owner}</td><td className="chip">{item.chip || '—'}</td><td>{formatDate(item.date)}</td>
            <td><span className={'status ' + (item.status === 'Aktif' ? 'is-active' : 'is-follow')}><i />{item.status}</span></td>
            <td><button className="icon-button row-button" aria-label={item.name + ' kaydını aç'} onClick={() => setSelected(item.id)}><ChevronRight size={18} /></button></td>
          </tr>)}</tbody></table></div>
          {results.length === 0 && <p className="empty">{ready ? 'Hasta kaydı bulunamadı.' : 'Kayıtlar yükleniyor…'}</p>}
          <div className="panel-footer"><span>{results.length ? `${start + 1}–${Math.min(start + 6, results.length)} / ${results.length} kayıt` : '0 kayıt'}</span><div><button className="icon-button outline" disabled={start === 0} aria-label="Önceki sayfa" onClick={() => setNumber(start / 6 - 1)}><ChevronLeft size={17} /></button><button className="icon-button outline" disabled={start + 6 >= results.length} aria-label="Sonraki sayfa" onClick={() => setNumber(start / 6 + 1)}><ChevronRight size={17} /></button></div></div>
        </section> : <section className="panel clinical"><h2>{page}</h2>{clinical.length ? clinical.map(entry => <article key={entry.id}><div><strong>{data.patients.find(item => item.id === entry.patientId)?.name ?? 'Hasta'}</strong><p>{entry.note}</p></div><time>{formatDate(entry.date)}</time></article>) : <p className="empty">Henüz kayıt yok.</p>}</section>}
    {patient && !editing && !adding && !certificate && <Modal title={patient.name} close={() => setSelected(undefined)}>
      <div className="identity"><Avatar patient={patient} /><div><strong>{patient.species} {patient.breed && '· ' + patient.breed}</strong><small>{patient.owner} {patient.phone && '· ' + patient.phone}</small></div></div>
      <div className="patient-facts"><div><small>Yaş</small><strong>{ageOf(patient.birthDate)}</strong></div><div><small>Doğum tarihi</small><strong>{patient.birthDate ? formatDate(patient.birthDate) : 'Belirtilmedi'}</strong></div>
        {patient.features && <div><small>Özellikler</small><p>{patient.features}</p></div>}
      </div>
      <div className="detail-actions">{data.entries.some(entry => entry.patientId === patient.id && entry.kind === 'Aşı') && <button className="secondary" onClick={() => setCertificate(true)}>Aşı karnesi</button>}<button className="secondary" onClick={() => { setPresetOwner(undefined); setEditing('edit'); }}>Düzenle</button><button className="primary" onClick={() => setAdding(true)}><Plus size={17} /> Klinik kayıt</button></div>
      <h3>Klinik geçmişi</h3>{data.entries.filter(entry => entry.patientId === patient.id).map(entry => <div key={entry.id} className="history"><strong>{entry.kind}</strong><time>{formatDate(entry.date)}</time><p>{entry.note}</p></div>)}
      {appointments(events).filter(item => item.patientId === patient.id).map(item => <div className="history" key={item.id}>
        <strong>Randevu · {item.stage}</strong><time>{formatDate(item.date)} · {clockTime(item.start)}</time><p>{item.reason}</p>
      </div>)}
      <ClinicalHistory events={events} patientId={patient.id} />
      {!events.some(event => event.type === 'clinical-record' && event.value.patientId === patient.id) && !data.entries.some(entry => entry.patientId === patient.id) && <p>Henüz klinik kaydı yok.</p>}
    </Modal>}
    {patient && certificate && <VaccineCard patient={patient} entries={data.entries} close={() => setCertificate(false)} />}
    {editing && <PatientForm owners={ownerGroups} presetOwner={presetOwner} patient={editing === 'edit' ? patient : undefined} close={() => setEditing(undefined)} save={async value => {
      await persist({ id: crypto.randomUUID(), type: 'patient', time: Date.now(), value }); setEditing(undefined);
    }} />}
    {adding && <EntryForm patients={data.patients} patientId={patient?.id} kind={kindByPage[page]} close={() => setAdding(false)} save={async value => {
      await persist({ id: crypto.randomUUID(), type: 'entry', time: Date.now(), value }); setAdding(false);
    }} />}
  </>;
}

export const patientModules: ClinicModule[] = pages.map(({ id, name, icon }) => ({
  id, name, icon, Screen: context => <ClinicRecords {...context} page={name} />,
  demoEvents: id === 'patients' ? demoEvents : undefined,
}));
