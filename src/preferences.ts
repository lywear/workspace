const snapKey = 'workspace:snap-objects'

export function readSnap() {
  try { return localStorage.getItem(snapKey) !== 'off' } catch { return true }
}

export function writeSnap(enabled: boolean) {
  try { localStorage.setItem(snapKey, enabled ? 'on' : 'off') } catch { /* The current session retains the setting. */ }
}

export const themes = ['graphite', 'light'] as const
export const accents = ['neutral', 'blue', 'mint', 'violet', 'amber'] as const
export type Appearance = { theme: typeof themes[number]; accent: typeof accents[number] }
const appearanceKey = 'workspace:appearance'
const defaultAppearance: Appearance = { theme: 'graphite', accent: 'neutral' }

export function readAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(appearanceKey) ?? 'null')
    return {
      theme: themes.includes(saved?.theme) ? saved.theme : defaultAppearance.theme,
      accent: accents.includes(saved?.accent) ? saved.accent : defaultAppearance.accent,
    }
  } catch { return defaultAppearance }
}

export function applyAppearance(value: Appearance) {
  document.documentElement.dataset.theme = value.theme
  document.documentElement.dataset.accent = value.accent
  try { localStorage.setItem(appearanceKey, JSON.stringify(value)) } catch { /* Keep the session preference. */ }
}
