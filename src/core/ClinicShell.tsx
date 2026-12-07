import { ModuleOverview, navigationGroups } from './ModuleOverview';
import { ownerPath } from '../paths';
import { canWrite, roleLabels } from '../modules/staff/roles';
import type { StaffRole } from '../modules/staff/roles';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronRight, CircleHelp, Cloud, CloudOff, Layers3, Menu, PawPrint, RefreshCw, Smartphone } from 'lucide-react';
import { Modal } from './Modal';
import { modules, moduleDemoEvents } from '../modules';
import type { Event } from '../model';
import { localRows, saveEvents } from '../storage';

export function ClinicShell({ uid, clinicId, role }: { uid?: string; clinicId?: string; role?: StaffRole }) {
  const scope = uid ? 'clinic/' + clinicId + '/' + uid : 'demo';
  const [events, setEvents] = useState<Event[]>([]);
  const [pending, setPending] = useState(0);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [syncStatus, setSyncStatus] = useState('');
  const [syncing, setSyncing] = useState(false);
  const inFlight = useRef(false);
  const [moduleId, setModuleId] = useState(modules[0].id);
  const [drawer, setDrawer] = useState(false);
  const [info, setInfo] = useState(false);
  const [notice, setNotice] = useState('');
  const { name: page, Screen } = modules.find(module => module.id === moduleId) ?? modules[0];
  const channel = useRef<BroadcastChannel | null>(null);

  const reload = useCallback(async () => {
    const rows = await localRows(scope);
    setEvents([...(!uid ? moduleDemoEvents : []), ...rows.map(row => row.event)]);
    setPending(rows.filter(row => row.pending).length);
    setReady(true);
  }, [scope, uid]);

  const synchronize = useCallback(async () => {
    if (!uid || !navigator.onLine || inFlight.current) return;
    inFlight.current = true;
    setSyncing(true);
    try {
      const { sync } = await import('../firebase');
      const rejected = await sync(scope, uid);
      setSyncStatus(rejected ? 'Eşitlenemeyen kayıt var' : 'Senkronize');
      channel.current?.postMessage('reload');
    } catch {
      setSyncStatus('Senkronizasyon bekliyor');
    } finally {
      await reload().catch(() => setNotice('Yerel veriler okunamadı.'));
      inFlight.current = false;
      setSyncing(false);
    }
  }, [reload, scope, uid]);

  useEffect(() => {
    const update = () => { setOnline(navigator.onLine); if (navigator.onLine) void synchronize(); };
    const load = () => { void reload().catch(() => setNotice('Yerel veriler okunamadı.')); };
    const broadcast = new BroadcastChannel(scope);
    channel.current = broadcast;
    broadcast.onmessage = load;
    load();
    void synchronize();
    const timer = window.setInterval(synchronize, 30_000);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      channel.current = null;
      broadcast.close();
      clearInterval(timer);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [reload, scope, synchronize]);

  async function persist(input: Event | Event[]) {
    const changes = Array.isArray(input) ? input : [input];
    if (role && changes.some(event => !canWrite(role, event.type))) {
      setNotice('Personel rolünüz bu işlemi değiştiremez.');
      throw new Error('Personel rolünüz bu işlem için yetkili değil.');
    }
    await saveEvents(scope, changes, Boolean(uid));
    try {
      await reload();
      setNotice('Kayıt kaydedildi.');
    } catch { setNotice('Kayıt saklandı, ancak görünüm yenilenemedi.'); }
    channel.current?.postMessage('reload');
    void synchronize();
  }

  function navigate(next: string) {
    setModuleId(next); setDrawer(false); setNotice('');
  }

  return <div className="layout">
    {drawer && <button className="overlay" aria-label="Menüyü kapat" onClick={() => setDrawer(false)} />}
    <aside className={drawer ? 'sidebar open' : 'sidebar'}>
      <button className="brand" onClick={() => navigate(modules[0].id)}><span className="brand-icon"><PawPrint size={22} /></span><span>VetKlinik<small>Klinik yönetimi</small></span></button>
      <nav aria-label="Klinik modülleri">
        <button className={moduleId === 'overview' ? 'active' : ''} aria-current={moduleId === 'overview' ? 'page' : undefined}
          onClick={() => navigate('overview')}><Layers3 size={18} /> Modüller</button>
        {navigationGroups.map(group => <div className="sidebar-group" key={group.name}>
          <div className="nav-label">{group.name}</div>
          {group.ids.map(id => {
            const module = modules.find(item => item.id === id);
            if (!module) return null;
            const Icon = module.icon;
            return <button key={id} className={moduleId === id ? 'active' : ''} aria-current={moduleId === id ? 'page' : undefined}
              onClick={() => navigate(id)}><Icon size={18} />{module.name}</button>;
          })}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <a href={ownerPath}><Smartphone size={18} /> Sahip portalı <ArrowUpRight size={14} className="push" /></a>
        <button onClick={() => { setInfo(true); setDrawer(false); }}><CircleHelp size={18} /> Uygulama bilgisi</button>
        <div className="profile"><span>VK</span><div><strong>{uid ? 'Klinik ekibi' : 'Örnek Klinik'}</strong><small>{uid ? roleLabels[role ?? 'legacy'] : 'Demo çalışma alanı'}</small></div>{uid && <button className="text-button" onClick={() => { void import('../firebase').then(module => module.logout()).catch(() => setNotice('Oturum kapatılamadı.')); }}>Çıkış</button>}</div>
      </div>
    </aside>
    <div className="work">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Menüyü aç" onClick={() => setDrawer(true)}><Menu size={22} /></button>
        <span className="breadcrumb">Çalışma alanı <ChevronRight size={14} /> <strong>{moduleId === 'overview' ? 'Modüller' : page}</strong></span>
        <div className="top-actions">
          <button className="sync" onClick={() => uid ? void synchronize() : setInfo(true)} disabled={syncing} title="Eşitleme durumu">{!online ? <CloudOff size={17} /> : syncing ? <RefreshCw size={17} /> : <Cloud size={17} />}<span>{!online ? 'Çevrimdışı' : syncing ? 'Eşitleniyor' : uid ? syncStatus || 'Bağlanıyor' : 'Yerel demo'}</span>{pending > 0 && <b>{pending}</b>}</button>
          <span className="app-version">Sürüm {import.meta.env.VITE_APP_VERSION}</span>
          <span className="top-avatar" title="Klinik ekibi">VK</span>
        </div>
      </header>
      <main className="content">
        {moduleId === 'overview' ? <ModuleOverview modules={modules} open={navigate} demo={!uid} /> :
          <Screen key={moduleId} events={events} role={role} clinicId={uid ? clinicId : undefined} ready={ready} persist={persist} />}
        <p className="notice" role="status">{notice}</p>
      </main>
    </div>
    {info && <Modal title="Uygulama bilgisi" close={() => setInfo(false)}><p><strong>Sürüm {import.meta.env.VITE_APP_VERSION}</strong></p><p>Kayıtlar bu cihazın tarayıcı deposuna yazılır. Uygulamayı tarayıcınızın yükleme menüsünden masaüstüne veya ana ekrana ekleyebilirsiniz.</p><p>{uid ? 'İnternet erişimi geri geldiğinde ve uygulama açıkken her 30 saniyede bir Firebase eşitlemesi yapılır.' : 'Demo kayıtları bu tarayıcıda saklanır. Firebase eşitlemesi yapılandırılmış klinik oturumlarında çalışır.'}</p></Modal>}
  </div>;
}
