import { Printer } from 'lucide-react';
import { Modal } from '../../core/Modal';
import { formatDate } from '../../model';
import type { Entry, Patient } from '../../model';

export function VaccineCard({ patient, entries, close }: { patient: Patient; entries: Entry[]; close: () => void }) {
  return <Modal title="Aşı karnesi" close={close}>
    <div className="vaccine-print">
      <h2>VetKlinik · Aşı karnesi</h2>
      <p>{patient.name} · {patient.species}{patient.breed && ' · ' + patient.breed}</p>
      <p>Hasta sahibi: {patient.owner}{patient.chip && ' · Mikroçip: ' + patient.chip}</p>
      <table><thead><tr><th>Tarih</th><th>Aşı kaydı</th></tr></thead><tbody>
        {entries.filter(item => item.patientId === patient.id && item.kind === 'Aşı').map(item =>
          <tr key={item.id}><td>{formatDate(item.date)}</td><td>{item.note}</td></tr>)}
      </tbody></table>
    </div>
    <div className="form-actions"><button className="primary" onClick={() => window.print()}><Printer size={16} /> Yazdır / PDF kaydet</button></div>
  </Modal>;
}
