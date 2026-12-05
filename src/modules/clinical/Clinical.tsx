import { useState } from 'react';
import type { FormEvent } from 'react';
import { ClipboardPlus, Download, Plus } from 'lucide-react';
import { Modal } from '../../core/Modal';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import { formatDate, records, today } from '../../model';
import type { Event } from '../../model';
import { currentClinical } from './model';
import { Dispense } from './Dispense';
import type { ClinicalEvent, ClinicalRecord } from './model';

const names = { exam: 'Muayene', weight: 'Kilo ölçümü', prescription: 'Reçete', lab: 'Tetkik', document: 'Belge / fotoğraf' } as const;
const types = Object.keys(names) as Array<keyof typeof names>;
const mimes = ['image/png', 'image/jpeg', 'application/pdf'];
const kilos = (grams: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 }).format(grams / 1000) + ' kg';

function show(record: ClinicalRecord) {
  switch (record.kind) {
    case 'exam': return [['Şikâyet', record.complaint], ['Bulgular', record.findings], ['Tanı', record.diagnosis], ['Tedavi ve takip', record.plan], ['Alerji / uyarı', record.alerts]];
    case 'weight': return [['Ölçülen kilo', kilos(record.grams)]];
    case 'prescription': return [['İlaç', record.drug], ['Doz', record.dose], ['Uygulama yolu', record.route], ['Sıklık', record.frequency], ['Süre', record.duration], ['Yenileme sayısı', String(record.refills)]];
    case 'lab': return [['Tetkik', record.test], ['Durum', record.status], ['Sonuç', [record.result, record.unit].filter(Boolean).join(' ')], ['Referans aralığı', record.range]];
    case 'document': return [['Dosya', record.name]];
  }
}

function download(record: Extract<ClinicalRecord, { kind: 'document' }>) {
  if (!mimes.includes(record.mime)) return;
  const content = Uint8Array.from(atob(record.data), item => item.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([content], { type: record.mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = record.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ClinicalHistory({ events, patientId, kind, onDispense, onLabResult }: {
  events: Event[]; patientId: string; kind?: ClinicalRecord['kind']; onDispense?: (value: { id: string; drug: string }) => void; onLabResult?: (id: string, value: Extract<ClinicalRecord, { kind: 'lab' }>) => void;
}) {
  const items = currentClinical(events.filter(event => event.type === 'clinical-record'))
    .filter(event => event.value.patientId === patientId && (!kind || event.value.kind === kind));
  const weights = items.filter(event => event.value.kind === 'weight').slice(0, 8).reverse();
  const maxWeight = Math.max(1, ...weights.map(event => event.value.kind === 'weight' ? event.value.grams : 0));
  return <>
    {weights.length > 1 && <div className="weight-chart" aria-label="Son kilo ölçümleri">
      {weights.map(({ id, value }) => value.kind === 'weight' && <div key={id}>
        <time>{formatDate(value.date)}</time><meter min={0} max={maxWeight} value={value.grams} aria-label={formatDate(value.date)} /><strong>{kilos(value.grams)}</strong>
      </div>)}
    </div>}
    {items.map(({ id, value }) => <article key={id} className="clinical-record history">
      <strong>{names[value.kind]}</strong><time>{formatDate(value.date)}</time>
      <dl>{show(value).filter(([, text]) => text).map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>
      {value.kind === 'prescription' && <>
        {events.filter(event => event.type === 'stock-movement').filter(event => event.value.prescriptionId === id).map(event =>
          <p key={event.id}>Stoktan teslim: {-event.value.delta}{event.value.lot && ' · Parti ' + event.value.lot}</p>)}
        {onDispense && <button className="secondary" onClick={() => onDispense({ id, drug: value.drug })}>İlaç teslimi</button>}
      </>}
      {value.kind === 'lab' && value.status === 'İstendi' && onLabResult &&
        <button className="secondary" onClick={() => onLabResult(id, value)}>Sonuç ekle</button>}
      {value.kind === 'document' && <button className="secondary" onClick={() => download(value)}><Download size={16} /> Dosyayı indir</button>}
    </article>)}
  </>;
}

function ClinicalForm({ patientId, initialLab, save, close }: {
  patientId: string; initialLab?: { id: string; value: Extract<ClinicalRecord, { kind: 'lab' }> }; save: (event: ClinicalEvent) => Promise<void>; close: () => void;
}) {
  const [kind, setKind] = useState<ClinicalRecord['kind']>(initialLab ? 'lab' : 'exam');
  const [labStatus, setLabStatus] = useState<'İstendi' | 'Sonuçlandı'>(initialLab ? 'Sonuçlandı' : 'İstendi');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '').trim();
    setBusy(true);
    setError('');
    try {
      let record: ClinicalRecord;
      switch (kind) {
        case 'exam': {
          const complaint = read('complaint');
          if (!complaint) throw new Error('Başvuru nedenini girin.');
          record = { kind, complaint, findings: read('findings'), diagnosis: read('diagnosis'), plan: read('plan'), alerts: read('alerts') };
          break;
        }
        case 'weight': {
          const grams = Math.round(Number(read('kg')) * 1000);
          if (!Number.isSafeInteger(grams) || grams < 1 || grams > 5000000) throw new Error('Geçerli bir kilo girin.');
          record = { kind, grams };
          break;
        }
        case 'prescription':
          record = { kind, drug: read('drug'), dose: read('dose'), route: read('route'), frequency: read('frequency'), duration: read('duration'), refills: Number(read('refills')) };
          if (![record.drug, record.dose, record.route, record.frequency, record.duration].every(Boolean)) throw new Error('Reçete alanlarını doldurun.');
          break;
        case 'lab':
          record = { kind, test: read('test'), result: read('result'), unit: read('unit'), range: read('range'), status: labStatus };
          if (!record.test || (labStatus === 'Sonuçlandı' && !record.result)) throw new Error('Tetkik adını ve varsa sonucu girin.');
          break;
        case 'document': {
          const file = data.get('attachment');
          if (!(file instanceof File) || !file.size || file.size > 200 * 1024 || !mimes.includes(file.type)) {
            throw new Error('En fazla 200 KB olan bir PDF, JPEG veya PNG dosyası seçin.');
          }
          const bytes = new Uint8Array(await file.arrayBuffer());
          const chunks = [];
          for (let offset = 0; offset < bytes.length; offset += 8192) chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
          record = { kind, name: file.name.slice(0, 180), mime: file.type, data: btoa(chunks.join('')) };
          break;
        }
      }
      await save({ type: 'clinical-record', value: { patientId, date: read('date'), ...(initialLab ? { recordId: initialLab.id } : {}), ...record } });
      close();
    } catch (problem) {
      setError(problem instanceof Error && problem.name === 'Error' ? problem.message : 'Kayıt saklanamadı.');
    } finally { setBusy(false); }
  }

  return <Modal title="Yeni klinik dosya kaydı" close={() => { if (!busy) close(); }}>
    <form className="form" onSubmit={submit}>
      <div className="form-grid"><label>Kayıt türü<select name="clinicalKind" value={kind} disabled={Boolean(initialLab)} onChange={event => setKind(event.target.value as ClinicalRecord['kind'])}>
        {types.map(key => <option key={key} value={key}>{names[key]}</option>)}
      </select></label>
      <label>Tarih<input name="date" type="date" defaultValue={today()} max={today()} required /></label></div>
      {kind === 'exam' && <>
        <label>Başvuru nedeni<textarea name="complaint" maxLength={1000} required /></label>
        <label>Bulgular<textarea name="findings" maxLength={2000} /></label>
        <label>Tanı<textarea name="diagnosis" maxLength={1000} /></label>
        <label>Tedavi ve takip planı<textarea name="plan" maxLength={2000} /></label>
        <label>Alerji veya klinik uyarı<input name="alerts" maxLength={300} /></label>
      </>}
      {kind === 'weight' && <label>Kilo (kg)<input name="kg" type="number" min=".001" max="5000" step=".001" required /></label>}
      {kind === 'prescription' && <div className="form-grid">
        <label>İlaç<input name="drug" maxLength={120} required /></label>
        <label>Doz<input name="dose" maxLength={120} required /></label>
        <label>Uygulama yolu<input name="route" maxLength={80} required /></label>
        <label>Sıklık<input name="frequency" maxLength={80} required /></label>
        <label>Süre<input name="duration" maxLength={80} required /></label>
        <label>Planlanan yenileme<input name="refills" type="number" min="0" max="99" step="1" defaultValue="0" required /></label>
      </div>}
      {kind === 'lab' && <>
        <label>Tetkik adı<input name="test" defaultValue={initialLab?.value.test} maxLength={120} required /></label>
        <label>Durum<select value={labStatus} onChange={event => setLabStatus(event.target.value as typeof labStatus)}><option>İstendi</option><option>Sonuçlandı</option></select></label>
        <label>Sonuç<textarea name="result" maxLength={1000} required={labStatus === 'Sonuçlandı'} /></label>
        <div className="form-grid"><label>Birim<input name="unit" defaultValue={initialLab?.value.unit} maxLength={40} /></label><label>Referans aralığı<input name="range" defaultValue={initialLab?.value.range} maxLength={120} /></label></div>
      </>}
      {kind === 'document' && <label>Belge veya fotoğraf (en fazla 200 KB)<input name="attachment" type="file" required accept={mimes.join(',')} /></label>}
      {error && <p role="alert">{error}</p>}
      <div className="form-actions"><button className="secondary" type="button" disabled={busy} onClick={close}>Vazgeç</button><button className="primary" disabled={busy}>Kaydet</button></div>
    </form>
  </Modal>;
}

function Clinical({ events, ready, persist }: ModuleContext) {
  const [selection, setSelection] = useState('');
  const [kind, setKind] = useState<ClinicalRecord['kind']>();
  const [adding, setAdding] = useState(false);
  const [lab, setLab] = useState<{ id: string; value: Extract<ClinicalRecord, { kind: 'lab' }> }>();
  const [dispensing, setDispensing] = useState<{ id: string; drug: string }>();
  const patients = records(events).patients;
  const patient = patients.find(item => item.id === selection) ?? patients[0];
  const alerts = patient ? events.filter(event => event.type === 'clinical-record' && event.value.patientId === patient.id)
    .flatMap(event => event.type === 'clinical-record' && event.value.kind === 'exam' && event.value.alerts ? [event.value.alerts] : []) : [];

  return <>
    <div className="page-heading"><div><h1>Klinik dosya</h1><p>Muayene, reçete, tetkik ve ölçümleri hasta bazında izleyin.</p></div>
      <button className="primary" disabled={!ready || !patient} onClick={() => setAdding(true)}><Plus size={18} /> Dosya kaydı</button></div>
    <section className="panel clinical">
      <div className="form form-grid">
        <label>Hasta<select name="clinicalPatient" value={patient?.id ?? ''} onChange={event => setSelection(event.target.value)}>
          {patients.map(item => <option key={item.id} value={item.id}>{item.name} · {item.owner}</option>)}
        </select></label>
        <label>Kayıt filtresi<select value={kind ?? ''} onChange={event => setKind((event.target.value || undefined) as typeof kind)}>
          <option value="">Tümü</option>{types.map(key => <option key={key} value={key}>{names[key]}</option>)}
        </select></label>
      </div>
      {!!alerts.length && <p className="clinical-alert"><strong>Alerji ve klinik uyarılar:</strong> {[...new Set(alerts)].join(' · ')}</p>}
      {patient && <ClinicalHistory events={events} patientId={patient.id} kind={kind} onDispense={setDispensing} onLabResult={(id, value) => setLab({ id, value })} />}
      {patient && !events.some(event => event.type === 'clinical-record' && event.value.patientId === patient.id && (!kind || event.value.kind === kind)) && <p className="empty">Bu görünümde kayıt yok.</p>}
      {!patient && <p className="empty">Önce bir hasta kaydı oluşturun.</p>}
    </section>
    {dispensing && <Dispense events={events} persist={persist} prescription={dispensing} close={() => setDispensing(undefined)} />}
    {patient && (adding || lab) && <ClinicalForm patientId={patient.id} initialLab={lab} close={() => { setAdding(false); setLab(undefined); }}
      save={event => persist({ ...event, id: crypto.randomUUID(), time: Date.now() })} />}
  </>;
}

export const clinicalModule: ClinicModule = { id: 'clinical', name: 'Klinik dosya', icon: ClipboardPlus, Screen: Clinical };
