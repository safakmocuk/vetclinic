import { reportsModule } from './reports/Reports';
import { staffModule } from './staff/Staff';
import { portalModule } from './portal/PortalAdmin';
import { billingModule } from './billing/Billing';
import { appointmentModule } from './appointments/Appointments';
import { clinicalModule } from './clinical/Clinical';
import type { ClinicModule } from '../core/modules';
import { patientModules } from './patients/ClinicRecords';
import { inventoryModule } from './inventory/Inventory';

import { careCalendarModule, reminderModule } from './reminders/Reminders';

export const modules: [ClinicModule, ...ClinicModule[]] = [
  appointmentModule, patientModules[0], patientModules[1], ...patientModules.slice(2), clinicalModule, inventoryModule, reminderModule, careCalendarModule, billingModule, portalModule, reportsModule, staffModule,
];
export const moduleDemoEvents = modules.flatMap(module => module.demoEvents ?? []);
