import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, PawPrint } from 'lucide-react';
import { ClinicShell } from './core/ClinicShell';
import { ageOf, groupOwners } from './modules/patients/owners';
import { Avatar } from './modules/patients/ClinicRecords';
import { demoEvents, formatDate, records } from './model';
import { OwnerPreferences, reminderInvitation } from './modules/reminders/OwnerPreferences';
import './style.css';

const clinicId = import.meta.env.VITE_FIREBASE_CLINIC_ID;
const cloudEnabled = Boolean(clinicId && import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID);

function Login() {
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError('');
    try {
      const { login } = await import('./firebase');
      await login(String(data.get('email')), String(data.get('password')));
      setError('Klinik erişimi doğrulanıyor…');
    } catch { setError('Giriş başarısız. Bilgilerinizi ve internet bağlantısını kontrol edin.'); }
  }
  return <main className="portal"><div className="brand"><span className="brand-icon"><PawPrint /></span>VetKlinik</div><h1>Klinik girişi</h1>
    <form onSubmit={submit} className="form"><label>E-posta<input name="email" type="email" autoComplete="username" required /></label><label>Parola<input name="password" type="password" autoComplete="current-password" required /></label><button className="primary">Giriş yap</button>{error && <p role="status">{error}</p>}</form></main>;
}

function OwnerDemo() {
  const [linkError, setLinkError] = useState('');
  function openInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const link = new URL(String(new FormData(event.currentTarget).get('link')));
      if (link.origin !== location.origin || link.pathname !== '/sahip' || !link.hash) throw new Error();
      location.hash = link.hash;
    } catch { setLinkError('Kliniğin paylaştığı hatırlatma bağlantısını girin.'); }
  }

  const { patients, entries } = records(demoEvents);
  const demoPets = groupOwners(patients).find(owner => owner.id === 'demo-zeynep')?.pets ?? [];
  const [petId, setPetId] = useState(demoPets[0]?.id);
  const pet = demoPets.find(item => item.id === petId);
  return <main className="portal">
    <a className="back" href="/"><ArrowLeft size={16} /> Klinik paneli</a>
    <div className="portal-brand"><span className="brand-icon"><PawPrint /></span><span className="tag">Örnek görünüm</span></div>
    <h1>Evcil hayvanım</h1>
    <p>Randevularınızı ve ziyaret geçmişinizi görüntüleyin.</p>
    <div className="pet-grid">{demoPets.map(item => <button className="pet-card" key={item.id} aria-pressed={item.id === petId} onClick={() => setPetId(item.id)}>
      <Avatar patient={item} /><span><strong>{item.name}</strong><small>{item.species} · {ageOf(item.birthDate)}</small></span>
    </button>)}</div>
    {pet && <section className="portal-card"><h2>{pet.name}</h2><p>{pet.species} · {pet.breed} · {ageOf(pet.birthDate)}</p>{pet.features && <p>{pet.features}</p>}</section>}
    {cloudEnabled && <form className="form portal-card" onSubmit={openInvitation}>
      <label>Hatırlatma bağlantısı<input name="link" type="url" required /></label>
      <button className="secondary">Hatırlatmayı aç</button>
      {linkError && <p role="alert">{linkError}</p>}
    </form>}
    <h2>Klinik geçmişi</h2>
    {entries.filter(entry => entry.patientId === pet?.id).map(entry => <article className="portal-card" key={entry.id}><strong>{entry.kind}</strong><span>{formatDate(entry.date)}</span><p>{entry.note}</p></article>)}
  </main>;
}

function App() {
  const [uid, setUid] = useState<string | null | undefined>(cloudEnabled ? undefined : null);
  const [authError, setAuthError] = useState(false);
  const [invitation, setInvitation] = useState(reminderInvitation);
  const ownerPortal = window.location.pathname === '/sahip';
  useEffect(() => {
    if (!cloudEnabled || ownerPortal) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    void import('./firebase').then(({ observeUser }) => {
      if (!disposed) unsubscribe = observeUser(setUid);
    }).catch(() => { if (!disposed) setAuthError(true); });
    return () => { disposed = true; unsubscribe?.(); };
  }, [ownerPortal]);
  useEffect(() => {
    if (!ownerPortal) return;
    const update = () => setInvitation(reminderInvitation());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, [ownerPortal]);
  if (ownerPortal) return cloudEnabled && invitation ? <OwnerPreferences key={invitation.id} invitation={invitation} /> : <OwnerDemo />;
  if (authError) return <main className="portal" role="alert">Firebase oturumu başlatılamadı.</main>;
  if (uid === undefined) return <main className="portal">Oturum yükleniyor…</main>;
  if (cloudEnabled && !uid) return <Login />;
  return <ClinicShell key={uid ?? 'demo'} uid={uid ?? undefined} clinicId={clinicId} />;
}

createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(console.error); });
}
