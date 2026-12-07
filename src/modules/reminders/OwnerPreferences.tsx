import { appBase } from '../../paths';
import { useState } from 'react';
import { Bell, BellOff } from 'lucide-react';

export function reminderInvitation() {
  const fields = new URLSearchParams(location.hash.slice(1));
  const clinic = fields.get('clinic');
  const id = fields.get('id');
  const code = fields.get('code');
  return clinic && id && code ? { clinic, id, code } : null;
}

export function OwnerPreferences({ invitation }: {
  invitation: NonNullable<ReturnType<typeof reminderInvitation>>;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [stopped, setStopped] = useState(false);

  async function update(action: 'subscribe' | 'stop') {
    setBusy(true);
    setStatus('');
    try {
      let subscription: PushSubscriptionJSON | undefined;
      if (action === 'subscribe') {
        const key = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY;
        if (!key || !('PushManager' in window) || !('serviceWorker' in navigator) || !('Notification' in window)) {
          setStatus('Mobil bildirim için desteklenen bir tarayıcı kullanın. iPhone’da VetKlinik’i Safari’den ana ekrana ekleyin ve sahip portalına bu bağlantıyı yapıştırın.');
          return;
        }
        if (await Notification.requestPermission() !== 'granted') {
          setStatus('Bildirim izni verilmedi. Cihaz ayarlarından izin verip yeniden deneyebilirsiniz.');
          return;
        }
        const registration = await navigator.serviceWorker.getRegistration(appBase);
        if (!registration?.active) { setStatus('Bildirim altyapısı hazırlanıyor. Sayfayı yenileyip tekrar deneyin.'); return; }
        const bytes = Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/')), character => character.charCodeAt(0));
        const active = await registration.pushManager.getSubscription();
        subscription = (active ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })).toJSON();
      }
      const { updateReminderPreferences } = await import('../../firebase');
      await updateReminderPreferences({ ...invitation, action, subscription });
      setStopped(action === 'stop');
      setStatus(action === 'subscribe' ? 'Bu cihaz için mobil bildirim etkin.' : 'Bu hatırlatma için planlanan gönderimler durduruldu.');
    } catch {
      setStatus('Tercih kaydedilemedi. Bağlantının güncel olduğunu ve kliniğin hatırlatmayı eşitlediğini kontrol edin.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="portal">
    <span className="brand-icon"><Bell size={22} /></span>
    <h1>Bakım hatırlatması</h1>
    <p>Bu hatırlatmayı cihazınızdan almak için mobil bildirimleri etkinleştirin.</p>
    <button className="primary" disabled={busy || stopped} onClick={() => void update('subscribe')}><Bell size={17} /> Mobil bildirimi etkinleştir</button>
    <button className="secondary" disabled={busy || stopped} onClick={() => void update('stop')}><BellOff size={17} /> Gönderimleri durdur</button>
    {status && <p role="status">{status}</p>}
  </main>;
}
