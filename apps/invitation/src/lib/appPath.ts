const basePath = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

export function appPath(path: string): string {
  if (!basePath || !path.startsWith('/') || path.startsWith('//') || path === basePath || path.startsWith(`${basePath}/`)) return path;
  return `${basePath}${path}`;
}

export function stripAppPath(path: string): string {
  return basePath && (path === basePath || path.startsWith(`${basePath}/`)) ? path.slice(basePath.length) || '/' : path;
}
