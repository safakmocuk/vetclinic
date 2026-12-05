import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import type { AuditRow } from '../../firebase';
import { roleLabels } from './roles';
import type { StaffRole } from './roles';

function Staff({ clinicId, role }: ModuleContext) {
  const [people, setPeople] = useState<Array<{ uid: string; role: StaffRole }>>([]);
  const [log, setLog] = useState<AuditRow[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [uid, setUid] = useState('');
  const [choice, setChoice] = useState<StaffRole | 'remove'>('vet');
  const time = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

  useEffect(() => {
    if (!clinicId || role !== 'admin') return;
    let active = true;
    void import('../../firebase').then(api => api.loadStaff()).then(current => {
      if (active) { setPeople(current.people); setLog(current.log); }
    }).catch(() => { if (active) setStatus('Personel ve denetim bilgileri alınamadı.'); });
    return () => { active = false; };
  }, [clinicId, role]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (choice === 'remove' && !window.confirm('Bu kullanıcının klinik erişimi kapatılsın mı?')) return;
    setBusy(true);
    try {
      const api = await import('../../firebase');
      await api.setStaff(uid.trim(), choice);
      const current = await api.loadStaff();
      setPeople(current.people); setLog(current.log); setStatus('Personel ayarı kaydedildi.');
    } catch { setStatus('Personel ayarı güncellenemedi. Kullanıcı kimliğini ve yetkinizi kontrol edin.'); }
    finally { setBusy(false); }
  }

  return <>
    <div className="page-heading"><div><h1>Personel ve denetim</h1><p>Klinik üyelerini ve kayıt değişikliklerini izleyin.</p></div></div>
    {clinicId && role === 'admin' ? <>
      <section className="panel clinical">
        <h2>Klinik üyeleri</h2>
        <form className="form" onSubmit={save}>
          <div className="form-grid"><label>Firebase kullanıcı kimliği<input value={uid} onChange={event => setUid(event.target.value)} maxLength={128} required /></label>
          <label>Rol<select value={choice} onChange={event => setChoice(event.target.value as typeof choice)}>
            <option value="vet">Hekim</option><option value="reception">Resepsiyon</option><option value="admin">Yönetici</option><option value="remove">Erişimi kapat</option>
          </select></label></div><button className="primary" disabled={busy}>Personeli kaydet</button>
        </form>
        {people.map(person => <article key={person.uid}>
          <button className="name" onClick={() => setUid(person.uid)}>{person.uid}</button><span>{roleLabels[person.role]}</span>
        </article>)}
      </section>
      <section className="panel clinical billing-catalog"><h2>Son kayıt hareketleri</h2>
        {log.map(item => <article key={item.id}>
          <div><strong>{item.action}</strong><p>{item.actor}{item.target && ' → ' + item.target}</p></div><time>{time.format(item.at)}</time>
        </article>)}
      </section>
    </> : <section className="panel clinical"><p>Bu ekran Firebase’de yönetici rolüyle açılır.</p></section>}
    {status && <p role="status">{status}</p>}
  </>;
}

export const staffModule: ClinicModule = { id: 'staff', name: 'Personel ve denetim', icon: ShieldCheck, Screen: Staff };
