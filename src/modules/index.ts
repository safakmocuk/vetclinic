import type { ClinicModule } from '../core/modules';
import { patientModules } from './patients/ClinicRecords';
import { inventoryModule } from './inventory/Inventory';

import { careCalendarModule, reminderModule } from './reminders/Reminders';

export const modules: [ClinicModule, ...ClinicModule[]] = [
  patientModules[0], ...patientModules.slice(1), inventoryModule, reminderModule, careCalendarModule,
];
export const moduleDemoEvents = modules.flatMap(module => module.demoEvents ?? []);
