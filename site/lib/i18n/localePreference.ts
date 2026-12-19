import { routing, type Locale } from './routing'

// 使用者在 LocaleSwitcher 手動選過的語系，根路徑導向時優先採用
export const LOCALE_STORAGE_KEY = 'orbcharts-locale'

// BCP 47 主語言 → 網站語系。繁體（zh-TW、zh-Hant…）與簡體（zh-CN、zh-Hans…）
// 主語言都是 zh，一律導向 zh；粵語（yue）也歸到 zh；未列出的語言視為不支援
export const PRIMARY_LANGUAGE_TO_LOCALE: Record<string, Locale> = {
  en: 'en',
  zh: 'zh',
  yue: 'zh',
}

export function saveLocalePreference(locale: Locale) {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // 隱私模式等情況下 localStorage 可能無法寫入，忽略即可
  }
}

/**
 * 產生根路徑導向用的 inline script（須在 hydration 前、靜態 HTML 中就執行）。
 * 判斷順序：手動選過的語系 → navigator.languages 中第一個支援的語言 → defaultLocale。
 */
export function createLocaleRedirectScript(basePath: string) {
  const config = {
    basePath,
    storageKey: LOCALE_STORAGE_KEY,
    locales: routing.locales,
    defaultLocale: routing.defaultLocale,
    map: PRIMARY_LANGUAGE_TO_LOCALE,
  }
  return `(function(c){
var locale = c.defaultLocale;
var saved = null;
try { saved = localStorage.getItem(c.storageKey); } catch (e) {}
if (c.locales.indexOf(saved) !== -1) { locale = saved; }
else {
  var langs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
  for (var i = 0; i < langs.length; i++) {
    var primary = String(langs[i] || '').toLowerCase().split('-')[0];
    if (Object.prototype.hasOwnProperty.call(c.map, primary)) { locale = c.map[primary]; break; }
  }
}
location.replace(c.basePath + '/' + locale + location.search + location.hash);
})(${JSON.stringify(config)});`
}
