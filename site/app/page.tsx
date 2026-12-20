import { appearanceScript } from '@/lib/appearance'
import { createLocaleRedirectScript } from '@/lib/i18n/localePreference'
import { routing } from '@/lib/i18n/routing'

// static export（GitHub Pages）沒有 middleware 可以讀 Accept-Language 做語系轉址，
// 改在瀏覽器端依使用者選過的語系或 navigator.languages 導向（見 localePreference.ts）。
// 只有根路徑會自動導向，/en、/zh 底下的頁面一律不轉址，以免爬蟲與分享連結看不到另一個語系。
// 不執行 JS 的使用者（爬蟲等）由 <noscript> 內的 meta refresh 導向預設語系；
// 不用 next/navigation 的 redirect()，因為它以 throw 中斷 render，無法輸出這些 fallback 內容。
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
const FALLBACK = `${BASE_PATH}/${routing.defaultLocale}`

export default function RootPage() {
  return (
    <html lang={routing.defaultLocale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
        <style>{'.dark { color-scheme: dark }'}</style>
        <script dangerouslySetInnerHTML={{ __html: createLocaleRedirectScript(BASE_PATH) }} />
        <noscript>
          <meta httpEquiv="refresh" content={`0; url=${FALLBACK}`} />
        </noscript>
      </head>
      <body>
        <p>
          Redirecting to <a href={FALLBACK}>{FALLBACK}</a>…
        </p>
      </body>
    </html>
  )
}
