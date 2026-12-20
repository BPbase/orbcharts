import { useCallback, useEffect, useRef, useState } from 'react'
import { useHomeData } from './HomeData'

const AUTOPLAY_INTERVAL = 3500
/** 手動切換後暫停自動輪播的時間 */
const INTERACTION_PAUSE = 8000

export function useDemoCarousel(count: number) {
  const { editorOpen } = useHomeData()
  const [viewIndex, setViewIndex] = useState(0)
  const [codeOpen, setCodeOpen] = useState(false)
  const [inView, setInView] = useState(false)
  const [hasEnteredView, setHasEnteredView] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const lastInteractionRef = useRef(0)

  // 進入視口才載入圖表；離開視口暫停輪播
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.intersectionRatio >= 0.1)
        if (entry.intersectionRatio >= 0.1) setHasEnteredView(true)
      },
      { threshold: 0.1 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // 自動輪播：reduced-motion 時不啟動；手動切換後暫停一段時間
  useEffect(() => {
    if (!inView || codeOpen || editorOpen) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (Date.now() - lastInteractionRef.current < INTERACTION_PAUSE) return
      setViewIndex((i) => (i + 1) % count)
    }, AUTOPLAY_INTERVAL)
    return () => window.clearInterval(id)
  }, [inView, count, codeOpen, editorOpen])

  const select = useCallback((index: number) => {
    lastInteractionRef.current = Date.now()
    setViewIndex(index)
  }, [])

  return { viewIndex, rootRef, select, hasEnteredView, codeOpen, setCodeOpen }
}
