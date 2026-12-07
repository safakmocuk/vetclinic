export const appBase = import.meta.env.BASE_URL;
export const ownerPath = appBase + 'sahip' + (appBase === '/' ? '' : '/');
export const normalizePath = (path: string) => path.replace(/\/$/, '');
