export function invitationBasePath() {
  const value = (process.env.BASE_PATH || '').replace(/\/$/, '');
  if (value && !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(value)) throw new Error('Invalid BASE_PATH');
  return value;
}

export function invitationPath(path: string): string {
  const base = invitationBasePath();
  return !base || !path.startsWith('/') || path.startsWith('//') || path === base || path.startsWith(`${base}/`) ? path : `${base}${path}`;
}

/** Keep SSR links and its inline fetch calls inside the invitation mount. */
export function rewriteInvitationHtml(html: string) {
  if (!invitationBasePath()) return html;
  return html
    .replace(/((?:href|src|action)=["'])(\/(?!\/)[^"']*)(["'])/g, (_m, before, url, after) => before + invitationPath(url) + after)
    .replace(/(fetch\(["'])(\/(?!\/)[^"']*)(["'])/g, (_m, before, url, after) => before + invitationPath(url) + after)
    .replace(/(url\(["']?)(\/(?!\/)[^)"']*)/g, (_m, before, url) => before + invitationPath(url));
}
