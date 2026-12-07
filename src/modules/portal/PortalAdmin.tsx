import { ownerPath } from '../../paths';
import { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import type { ClinicModule, ModuleContext } from '../../core/modules';
import type { PortalRequest } from '../../firebase';
import { formatDate, records } from '../../model';
import { Modal } from '../../core/Modal';

function PortalAdmin({ events, clinicId }: ModuleContext) {
  const { patients, entries } = records(events);
  const [selection, setSelection] = useState('');
  const [requests, setRequests] = useState<PortalRequest[]>([]);
  const [includeVaccines, setIncludeVaccines] = useState(false);
  const [link, setLink] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<PortalRequest>();
  const patient = patients.find(item => item.id === selection) ?? patients[0];

  useEffect(() => {
    if (!clinicId) return;
    let active = true;
    let stop: (() => void) | undefined;
    void import('../../firebase').then(api => {
      if (active) stop = api.observeClinicRequests(setRequests, () => setNotice('Mesajlar alınamadı.'));
    }).catch(() => { if (active) setNotice('Mesajlar alınamadı.'); });
    return () => { active = false; stop?.(); };
  }, [clinicId]);

  async function process(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try { await work(); }
    catch { setNotice('İşlem tamamlanamadı. Firebase bağlantısını kontrol edin.'); }
    finally { setBusy(false); }
  }

  return <>
    <div className="page-heading"><div><h1>Sahip erişimi ve mesajlar</h1><p>Hasta özeti paylaşın ve sahip taleplerini yanıtlayın.</p></div></div>
    {!clinicId ? <section className="panel clinical"><p>Sahip hesabı ve mesajlaşma Firebase bağlantısıyla çalışır.</p></section> : <>
      <section className="panel clinical">
        <h2>Hasta paylaşımı</h2>
        <div className="form">
          <label>Hasta<select value={patient?.id ?? ''} onChange={event => { setSelection(event.target.value); setLink(''); }}>
            {patients.map(item => <option key={item.id} value={item.id}>{item.name} · {item.owner}</option>)}
          </select></label>
          <fieldset className="reminder-options"><legend>Paylaşılan kayıt</legend>
            <p>Hayvanın adı, türü ve ırkı paylaşılır.</p>
            <label><input type="checkbox" checked={includeVaccines} onChange={event => setIncludeVaccines(event.target.checked)} /> Aşı tarihlerini paylaş</label>
          </fieldset>
          <div className="tools"><button className="primary" disabled={!patient || busy} onClick={() => void process(async () => {
            if (!patient) return;
            setLink('');
            const api = await import('../../firebase');
            const result = await api.publishOwnerShare({
              patientId: patient.id, name: patient.name, species: patient.species, breed: patient.breed,
              vaccines: includeVaccines ? entries.filter(item => item.patientId === patient.id && item.kind === 'Aşı').map(item => item.date) : [],
            });
            if (!result.data.invite) { setNotice('Sahip özeti güncellendi.'); return; }
            const url = new URL(ownerPath, location.origin);
            url.hash = new URLSearchParams({ share: result.data.shareId, invite: result.data.invite }).toString();
            setLink(url.toString());
          })}>Paylaş / güncelle</button>
          <button className="secondary" disabled={!patient || busy} onClick={() => {
            if (!patient || !window.confirm(patient.name + ' için sahip erişimi kapatılsın mı?')) return;
            void process(async () => {
              const api = await import('../../firebase'); await api.revokeOwnerShare(patient.id);
              setLink(''); setNotice('Sahip erişimi kapatıldı.');
            });
          }}>Erişimi kapat</button></div>
          {link && <label>Tek kullanımlık davet<input readOnly value={link} onFocus={event => event.currentTarget.select()} /></label>}
        </div>
      </section>
      <section className="panel clinical billing-catalog">
        <h2>Sahip talepleri</h2>
        {requests.map(item => <article key={item.id}>
          <div><strong>{item.patient} · {item.kind}</strong>{item.proposedDate && <p>{formatDate(item.proposedDate)}</p>}<p>{item.text}</p>
            {item.reply && <p><strong>Yanıt:</strong> {item.reply}</p>}</div>
          <button className="secondary" onClick={() => setSelectedRequest(item)}>{item.reply ? 'Yanıtı düzenle' : 'Yanıtla'}</button>
        </article>)}
        {!requests.length && <p>Henüz sahip talebi yok.</p>}
      </section>
    </>}
    {notice && <p role="status">{notice}</p>}
    {selectedRequest && <Modal title="Sahip talebini yanıtla" close={() => setSelectedRequest(undefined)}>
      <form className="form" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void process(async () => {
          const api = await import('../../firebase');
          await api.answerOwnerRequest(selectedRequest.id, String(data.get('reply')));
          setSelectedRequest(undefined); setNotice('Yanıt kaydedildi.');
        });
      }}><p>{selectedRequest.text}</p><label>Yanıt<textarea name="reply" defaultValue={selectedRequest.reply} maxLength={1000} required /></label>
        {notice && <p role="status">{notice}</p>}<button className="primary" disabled={busy}>Yanıt gönder</button></form>
    </Modal>}
  </>;
}
export const portalModule: ClinicModule = { id: 'portal', name: 'Sahip erişimi ve mesajlar', icon: MessageSquare, Screen: PortalAdmin };
