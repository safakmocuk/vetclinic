import { appBase } from './paths';
import { openDB } from 'idb';
import type { Event } from './model';

type Row = { key: string; scope: string; event: Event; pending: boolean };
const database = openDB(appBase === '/' ? 'vetklinik' : 'vetklinik:' + appBase, 1, {
  upgrade(db) {
    db.createObjectStore('events', { keyPath: 'key' }).createIndex('scope', 'scope');
  },
});
export async function localRows(scope: string): Promise<Row[]> {
  return (await database).getAllFromIndex('events', 'scope', scope);
}
export async function saveEvents(scope: string, events: Event[], pending: boolean) {
  const tx = (await database).transaction('events', 'readwrite');
  for (const event of events) {
    await tx.store.put({ key: scope + '/' + event.id, scope, event, pending });
  }
  await tx.done;
}
