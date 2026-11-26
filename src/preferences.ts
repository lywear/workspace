const snapKey = 'workspace:snap-objects'

export function readSnap() {
  try { return localStorage.getItem(snapKey) !== 'off' } catch { return true }
}

export function writeSnap(enabled: boolean) {
  try { localStorage.setItem(snapKey, enabled ? 'on' : 'off') } catch { /* The current session retains the setting. */ }
}
