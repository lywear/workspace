export type Language = 'ru' | 'en'
const key = 'workspace:language'

export function readLanguage(): Language {
  try { return localStorage.getItem(key) === 'en' ? 'en' : 'ru' } catch { return 'ru' }
}

export function translate(ru: string, en: string) {
  return readLanguage() === 'en' ? en : ru
}
