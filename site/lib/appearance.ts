export type ColorMode = 'light' | 'dark'
export type Appearance = ColorMode | 'auto'

export const APPEARANCE_KEY = 'orbcharts-appearance'
export const DARK_QUERY = '(prefers-color-scheme: dark)'

// 官網的預設色盤都是淺色，深色範例須明寫 colorScheme。
export function themeExpression(palette: string, mode: ColorMode) {
  return mode === 'dark' ? `{ ...${palette}, colorScheme: 'dark' }` : palette
}

// 靜態頁在載入 React 前就套用偏好。未選過時一律使用淺色。
export const appearanceScript = `(function(){
  var preference;
  try { preference = localStorage.getItem('${APPEARANCE_KEY}'); } catch {}
  var dark = preference === 'dark' || (preference === 'auto' && matchMedia('${DARK_QUERY}').matches);
  document.documentElement.classList.toggle('dark', dark);
})();`
