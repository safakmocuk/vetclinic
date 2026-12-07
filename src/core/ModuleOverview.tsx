import { ArrowUpRight, Layers3 } from 'lucide-react';
import { appBase } from '../paths';
import type { ClinicModule } from './modules';

export const navigationGroups = [
  { name: 'Klinik', ids: ['appointments', 'patients', 'owners', 'clinical', 'exams', 'vaccines'] },
  { name: 'Takip ve işletme', ids: ['care-calendar', 'vaccine-reminders', 'inventory', 'billing', 'reports'] },
  { name: 'Erişim', ids: ['portal', 'staff'] },
];

const previews = [
  { id: 'appointments', image: 'calendar', detail: 'Hekim programı, yaklaşan randevular ve hasta kabulü.' },
  { id: 'patients', image: 'patients', detail: 'Hasta profilleri, sahip bilgileri ve kayıt araması.' },
  { id: 'care-calendar', image: 'care', detail: 'Aşı ve parazit uygulamalarının günlük takibi.' },
];

export function ModuleOverview({ modules, open, demo }: {
  modules: ClinicModule[]; open: (id: string) => void; demo: boolean;
}) {
  return <>
    <div className="page-heading"><div><h1>Modüller</h1><p>Klinik iş akışını seçip ilgili ekrana geçin.</p></div></div>
    {demo && <div className="module-previews">
      {previews.map(({ id, image, detail }) => {
        const module = modules.find(item => item.id === id);
        if (!module) return null;
        return <button type="button" className="module-preview panel" onClick={() => open(id)} key={id}>
          <div className="module-image"><img src={appBase + 'previews/' + image + '.webp'} alt="" width="768" height="448" loading="lazy" /></div>
          <div className="module-preview-label"><span><strong>{module.name}</strong><small>{detail}</small></span><ArrowUpRight size={19} /></div>
        </button>;
      })}
    </div>}
    <div className="module-directory">
      {navigationGroups.map(group => <section className="panel" key={group.name}>
        <div className="panel-head"><h2>{group.name}</h2><Layers3 size={17} /></div>
        <div className="module-directory-links">{group.ids.map(id => {
          const module = modules.find(item => item.id === id);
          if (!module) return null;
          const Icon = module.icon;
          return <button key={id} onClick={() => open(id)}><Icon size={17} /><span>{module.name}</span><ArrowUpRight size={15} /></button>;
        })}</div>
      </section>)}
    </div>
  </>;
}
