import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { Event } from '../model';

export type ModuleContext = {
  events: Event[];
  ready: boolean;
  clinicId?: string;
  persist: (event: Event) => Promise<void>;
};

export type ClinicModule = {
  id: string;
  name: string;
  icon: LucideIcon;
  Screen: ComponentType<ModuleContext>;
  demoEvents?: Event[];
};
