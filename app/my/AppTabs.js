'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { isNativeApp } from '../../lib/native'

// 生徒用ページの下に出すタブ。スマホの幅とストア版アプリで出す（パソコンの幅では出さない）。
// 練習やテストの最中は、気が散らないように出さない。
const TABS = [
  { href: '/my', label: 'Today', match: p => p === '/my' || p === '/my/letters',
    icon: <path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" /> },
  { href: '/my/stories', label: 'Stories', match: p => p.startsWith('/my/stories'),
    icon: <path d="M5 4.5h9.5A2.5 2.5 0 0 1 17 7v13H7.5A2.5 2.5 0 0 1 5 17.5zM17 7h2v13M8.5 9h5M8.5 12.5h5" /> },
  { href: '/my/words', label: 'Words', match: p => p.startsWith('/my/words'),
    icon: <path d="M4 6h11v12H4zM15 9h5v9h-5M7 10h5M7 13.5h3.5" /> },
  { href: '/my/review', label: 'Review', match: p => p.startsWith('/my/review'),
    icon: <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5" /> },
  { href: '/account', label: 'Account', match: p => p.startsWith('/account'),
    icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" /> },
]

const FOCUS = [/^\/my\/words\/(practice|write)/, /^\/my\/test\//, /^\/my\/drill\//, /^\/my\/letters\/./]

export default function AppTabs() {
  const path = usePathname() || ''
  const [native, setNative] = useState(false)
  useEffect(() => {
    const n = isNativeApp(); setNative(n); document.documentElement.classList.toggle('ng-native', n)
    // Android の「戻る」ボタン：前の画面に戻る。戻る先がなければアプリを閉じずに裏へ
    const App = n && window.Capacitor?.Plugins?.App
    if (!App?.addListener) return
    let h
    Promise.resolve(App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack || history.length > 1) history.back()
      else App.minimizeApp?.()
    })).then(x => { h = x })
    return () => { try { h?.remove?.() } catch {} }
  }, [])
  if (FOCUS.some(r => r.test(path))) return null

  return (
    <>
      <style>{`
        .ng-tabs{position:fixed;left:0;right:0;bottom:0;z-index:50;display:none;background:#fff;border-top:1px solid #e2e8f0;
          box-shadow:0 -4px 14px rgba(15,23,42,.06);padding:6px 4px calc(6px + env(safe-area-inset-bottom))}
        .ng-tabs a{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:52px;justify-content:center;
          color:#64748b;text-decoration:none;font:600 11px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;border-radius:10px}
        .ng-tabs a[aria-current=page]{color:#e11d48}
        .ng-tabs svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
        .ng-tabs-gap{display:none;height:calc(72px + env(safe-area-inset-bottom))}
        @media (max-width:760px){.ng-tabs{display:flex}.ng-tabs-gap{display:block}}
        .ng-tabs.on{display:flex}.ng-tabs-gap.on{display:block}
      `}</style>
      <div className={'ng-tabs-gap' + (native ? ' on' : '')} />
      <nav className={'ng-tabs' + (native ? ' on' : '')} aria-label="App">
        {TABS.map(t => {
          const on = t.match(path)
          return (
            <a key={t.href} href={t.href} aria-current={on ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{t.icon}</svg>
              {t.label}
            </a>
          )
        })}
      </nav>
    </>
  )
}
