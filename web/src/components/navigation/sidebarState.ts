export type SidebarPlatform = 'customer' | 'partner';
export const sidebarPreferenceKey = (platform: SidebarPlatform) => `starvnt:${platform}:sidebar-collapsed`;
export function readCollapsed(platform: SidebarPlatform, storage?: Pick<Storage, 'getItem'>, compact = false): boolean {
  try {
    const saved = storage?.getItem(sidebarPreferenceKey(platform));
    return saved === 'true' ? true : saved === 'false' ? false : compact;
  } catch { return compact; }
}
export function saveCollapsed(platform: SidebarPlatform, collapsed: boolean, storage?: Pick<Storage, 'setItem'>): void {
  try { storage?.setItem(sidebarPreferenceKey(platform), String(collapsed)); } catch { /* Private mode may disable storage. */ }
}
export function swipeDirection(start: { x: number; y: number }, end: { x: number; y: number }): 'left' | 'right' | null {
  const dx = end.x - start.x, dy = end.y - start.y;
  return Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.5 ? dx < 0 ? 'left' : 'right' : null;
}
