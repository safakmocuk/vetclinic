import { normalizePath, ownerPath } from '../../paths';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { PawPrint } from 'lucide-react';
import type { PortalPet, PortalRequest } from '../../firebase';
import { formatDate, today } from '../../model';

export function OwnerPortal({ hash }: { hash: string }) {
  const fields = new URLSearchParams(hash.slice(1));
  const share = fields.get('share');
  const invite = fields.get('invite');
  const [account, setAccount] = useState<{ uid: string; email: string | null; verified: boolean } | null>();
  const [pets, setPets] = useState<PortalPet[]>([]);
  const [selection, setSelection] = useState('');
  const [messages, setMessages] = useState<PortalRequest[]>([]);
  const [register, setRegister] = useState(false);
  const [kind, setKind] = useState('Mesaj');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const pet = pets.find(item => item.id === selection) ?? pets[0];

  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;
    void import('../../firebase').then(api => {
      if (active) stop = api.observeAccount(setAccount);
    }).catch(() => { if (active) setStatus('Oturum servisine erişilemedi.'); });
    return () => { active = false; stop?.(); };
  }, []);

  useEffect(() => {
    if (!account?.verified) return;
    const uid = account.uid;
    let active = true;
    let stop: (() => void) | undefined;
    void import('../../firebase').then(api => {
      if (active) stop = api.observeOwnerPets(uid, setPets, () => { setPets([]); setStatus('Hayvan listesi alınamadı.'); });
    }).catch(() => { if (active) setStatus('Hayvan listesi alınamadı.'); });
    return () => { active = false; stop?.(); };
  }, [account]);

  useEffect(() => {
    if (!account?.verified || !pet) return;
    const { uid } = account;
    const id = pet.id;
    let active = true;
    let stop: (() => void) | undefined;
    void import('../../firebase').then(api => {
      if (active) stop = api.observeOwnerMessages(uid, id, setMessages, () => { setMessages([]); setStatus('Mesajlar alınamadı.'); });
    }).catch(() => { if (active) setStatus('Mesajlar alınamadı.'); });
    return () => { active = false; stop?.(); };
  }, [account, pet?.id, pet]);

  async function run(task: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setStatus('');
    try { await task(); }
    catch { setStatus('İşlem tamamlanamadı. Bağlantıyı, oturumu veya davet bilgilerini kontrol edin.'); }
    finally { setBusy(false); }
  }

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(async () => {
      const api = await import('../../firebase');
      const email = String(data.get('email'));
      const password = String(data.get('password'));
      if (register) await api.registerOwner(email, password);
      else await api.login(email, password);
    });
  }

  return <main className="portal">
    <div className="brand"><span className="brand-icon"><PawPrint /></span>VetKlinik</div>
    <h1>Sahip portalı</h1>
    {account === undefined && <p>Oturum yükleniyor…</p>}
    {account === null && <form className="form" onSubmit={authenticate}>
      <label>E-posta<input name="email" required type="email" autoComplete="username" /></label>
      <label>Parola<input name="password" required type="password" minLength={6} autoComplete={register ? 'new-password' : 'current-password'} /></label>
      <button className="primary" disabled={busy}>{register ? 'Hesap oluştur' : 'Giriş yap'}</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => setRegister(!register)}>{register ? 'Hesabım var' : 'Yeni hesap oluştur'}</button>
    </form>}
    {account && <button className="secondary" disabled={busy} onClick={() => void run(async () => {
      const api = await import('../../firebase'); await api.logout(); setPets([]); setMessages([]); setSelection('');
    })}>Çıkış yap</button>}
    {account && !account.verified && <>
      <p>{account.email} adresine gelen doğrulama bağlantısını açın. Ardından tekrar giriş yapın.</p>
      <button className="secondary" disabled={busy} onClick={() => void run(async () => {
        const api = await import('../../firebase'); await api.verifyOwner(); setStatus('Doğrulama e-postası istendi.');
      })}>Doğrulama e-postası gönder</button>
    </>}
    {account?.verified && share && invite && <button className="primary" disabled={busy} onClick={() => void run(async () => {
      const api = await import('../../firebase'); await api.redeemOwnerShare(share, invite); location.hash = '';
    })}>Klinik davetini kabul et</button>}
    {account?.verified && !pets.length && <p>Klinik tarafından paylaşılan hayvan kaydı bulunamadı.</p>}
    {account?.verified && pets.length > 0 && <div className="pet-grid">
      {pets.map(item => <button className="pet-card" key={item.id} aria-pressed={pet?.id === item.id} onClick={() => { if (item.id !== pet?.id) { setMessages([]); setSelection(item.id); } }}>
        <span><strong>{item.name}</strong><small>{item.species} · {item.breed}</small></span>
      </button>)}
    </div>}
    {account?.verified && pet && <>
      <section className="portal-card"><h2>{pet.name} · Aşı tarihleri</h2>
        {pet.vaccines.length ? pet.vaccines.map((value, index) => <p key={index}>{formatDate(value)}</p>) : <p>Paylaşılan aşı kaydı yok.</p>}
      </section>
      <form className="form portal-card" key={pet.id} onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        void run(async () => {
          const api = await import('../../firebase');
          await api.sendOwnerRequest({ shareId: pet.id, kind, text: String(data.get('text')), proposedDate: String(data.get('date') ?? '') });
          form.reset(); setStatus('Talep kliniğe iletildi.');
        });
      }}>
        <label>Konu<select value={kind} onChange={event => setKind(event.target.value)}><option>Mesaj</option><option>Randevu talebi</option></select></label>
        {kind === 'Randevu talebi' && <label>Tercih edilen gün<input type="date" min={today()} name="date" required /></label>}
        <label>Mesaj<textarea name="text" maxLength={1000} required /></label>
        <button className="primary" disabled={busy}>Kliniğe ilet</button>
      </form>
      {messages.map(item => <article className="portal-card" key={item.id}><strong>{item.kind}</strong>
        {item.proposedDate && <time>{formatDate(item.proposedDate)}</time>}<p>{item.text}</p>{item.reply && <p><strong>Klinik:</strong> {item.reply}</p>}
      </article>)}
    </>}
    <form className="form portal-card" onSubmit={event => {
      event.preventDefault();
      try {
        const link = new URL(String(new FormData(event.currentTarget).get('link')));
        if (link.origin !== location.origin || normalizePath(link.pathname) !== normalizePath(ownerPath) || !link.hash) throw new Error();
        location.hash = link.hash;
      } catch { setStatus('Kliniğin paylaştığı VetKlinik bağlantısını girin.'); }
    }}>
      <label>Davet veya hatırlatma bağlantısı<input name="link" type="url" required /></label>
      <button className="secondary">Bağlantıyı aç</button>
    </form>
    {status && <p role="status">{status}</p>}
  </main>;
}
