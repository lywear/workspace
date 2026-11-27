import { en } from './locales/en'
import { ru } from './locales/ru'

export const languages = ['ru', 'en'] as const
export type Language = typeof languages[number]
export type MessageKey = keyof typeof ru
const dictionaries: Record<Language, Record<MessageKey, string>> = { en, ru }
const storageKey = 'workspace:language'

function storedLanguage(): Language {
  try { return localStorage.getItem(storageKey) === 'en' ? 'en' : 'ru' } catch { return 'ru' }
}

let language = storedLanguage()

export function readLanguage() {
  return language
}

export function t(key: MessageKey, ...values: (string | number)[]) {
  const text = dictionaries[language][key]
  return values.length ? text.replace(/\{(\d+)\}/g, (placeholder, index) => String(values[Number(index)] ?? placeholder)) : text
}

export function localizedOptions<T extends string>(options: readonly { value: T; label: MessageKey }[]) {
  return options.map(({ value, label }) => ({ value, label: t(label) }))
}

export function applyLanguage(next: Language) {
  language = next
  document.documentElement.lang = next
  document.title = t('appTitle')
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('appDescription'))
  try { localStorage.setItem(storageKey, next) } catch { /* Keep the session preference. */ }
}

export class LocalizedError extends Error {
  constructor(readonly key: MessageKey) {
    super(t(key))
  }
}
