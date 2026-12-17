'use client'

import { useContext, useEffect, useRef } from 'react'
import type { OrbCharts } from '@orbcharts/core'
import { DemoThemeContext } from './DemoThemeContext'
import { cn } from '@/lib/utils'
import { getExampleById } from '@/lib/examples/registry'

interface Props {
  exampleId: string
  className?: string
}

// 多張卡片同時進入視窗時，讓已建立的圖表有機會先繪製一幀。
const pendingPreviews = new Set<() => void>()
let previewFrame = 0

function drawNextPreview() {
  previewFrame = 0
  const next = pendingPreviews.values().next().value
  if (next) {
    pendingPreviews.delete(next)
    if (pendingPreviews.size) previewFrame = requestAnimationFrame(drawNextPreview)
    next()
  }
}

function enqueuePreview(create: () => void) {
  pendingPreviews.add(create)
  if (!previewFrame) previewFrame = requestAnimationFrame(drawNextPreview)
}

/**
 * 範例圖表的縮小版即時預覽（展示頁卡片、遊樂場切換選單共用）。
 * - 首次接近視口時繪製，離開後保留 SVG 縮圖並釋放圖表
 * - 純展示：pointer-events-none、aria-hidden
 * - 與遊樂場共用 createExampleChart 工廠，保證呈現一致
 */
export function ExampleChart({ exampleId, className }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const theme = useContext(DemoThemeContext)

  useEffect(() => {
    const el = containerRef.current
    const spec = getExampleById(exampleId)
    if (!el || !spec) return

    let chart: OrbCharts | undefined
    let snapshot: { url: string; width: number; height: number } | undefined
    let nearby = false
    let generation = 0
    let captureTimer = 0
    let captureDeadline = 0

    const destroyChart = () => {
      chart?.destroy()
      chart = undefined
      el.replaceChildren()
    }

    const discardSnapshot = () => {
      if (snapshot) URL.revokeObjectURL(snapshot.url)
      snapshot = undefined
    }

    let queued: (() => void) | undefined
    const cancelQueued = () => {
      if (queued) pendingPreviews.delete(queued)
      queued = undefined
    }

    const create = async (request: number) => {
      const { createExampleChart } = await import('@/lib/examples/create-chart')
      if (request !== generation) return
      queued = () => {
        queued = undefined
        if (request === generation && el.clientWidth && el.clientHeight) {
          chart = createExampleChart(el, spec, { preview: true, theme }).chart
        }
      }
      enqueuePreview(queued)
    }

    const show = () => {
      if (snapshot && (snapshot.width !== el.clientWidth || snapshot.height !== el.clientHeight)) {
        discardSnapshot()
        el.replaceChildren()
      }
      if (snapshot) {
        const img = new Image()
        img.className = 'absolute inset-0 h-full w-full'
        img.alt = ''
        img.src = snapshot.url
        el.replaceChildren(img)
      } else if (!chart) {
        create(++generation).catch(() => {
          // 建立失敗時保留卡片標題與連結
        })
      }
    }

    const capture = () => {
      changes.disconnect()
      window.clearTimeout(captureTimer)
      window.clearTimeout(captureDeadline)
      const svg = el.querySelector<SVGSVGElement>('svg.orbcharts-root-svg')
      // 圖軸試排期間，SVG 已經有格線和文字，資料圖層仍隱藏。
      // 快速捲出時略過這張快照，回到可見範圍時重新建立圖表。
      const measuring = svg && Array.from(svg.children).some(child =>
        child instanceof SVGGElement && child.style.visibility === 'hidden')
      if (!measuring && svg?.querySelector('path,rect,circle,line,text,polygon,ellipse,image')) {
        const copy = svg.cloneNode(true) as SVGSVGElement
        const inherited = getComputedStyle(svg)
        copy.style.fontFamily = inherited.fontFamily
        copy.style.color = inherited.color
        const source = new XMLSerializer().serializeToString(copy)
        snapshot = {
          url: URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' })),
          width: el.clientWidth,
          height: el.clientHeight,
        }
      }
      destroyChart()
    }

    // 靜態圖等進場與版面更新停下再取圖，避免快速捲動留下半透明的畫面。
    // 播放中的範例則保留離開時的影格。
    const playing = spec.chart.plugins.some(p => p.type === 'RacingPlot' || p.params?.FramePlayer)
    const scheduleCapture = () => {
      window.clearTimeout(captureTimer)
      captureTimer = window.setTimeout(capture, 120)
    }
    const changes = new MutationObserver(scheduleCapture)
    const observer = new IntersectionObserver(
      (entries) => {
        nearby = entries[entries.length - 1].isIntersecting
        cancelQueued()
        generation++
        changes.disconnect()
        window.clearTimeout(captureTimer)
        window.clearTimeout(captureDeadline)
        if (nearby) {
          show()
        } else if (chart) {
          if (playing) capture()
          else {
            changes.observe(el, { attributes: true, childList: true, subtree: true, characterData: true })
            scheduleCapture()
            // 持續更新的版面（例如力導向圖）也須限時釋放。
            captureDeadline = window.setTimeout(capture, 1000)
          }
        } else {
          el.replaceChildren()
        }
      },
      { rootMargin: '100px 0px', threshold: 0 }
    )
    const resize = new ResizeObserver(() => {
      if (nearby && !chart && !queued && el.clientWidth && el.clientHeight &&
          (!snapshot || snapshot.width !== el.clientWidth || snapshot.height !== el.clientHeight)) {
        show()
      }
    })
    observer.observe(el)
    resize.observe(el)

    return () => {
      cancelQueued()
      generation++
      changes.disconnect()
      observer.disconnect()
      resize.disconnect()
      window.clearTimeout(captureTimer)
      window.clearTimeout(captureDeadline)
      destroyChart()
      discardSnapshot()
    }
  }, [exampleId, theme])

  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none h-full w-full overflow-hidden', className)}
    >
      {/*
       * 以 CSS transform 將整張圖表縮小 50%（含字級、線寬、間距一併縮小），
       * 而非僅縮小容器尺寸——卡片上能看到比例完整的圖表。
       * relative：OrbCharts 的 SVG 是 position:absolute，容器必須是 positioned
       * ancestor，否則在捲動容器（如選擇範例 Dialog）內 SVG 不會跟著捲動。
       */}
      <div ref={containerRef} className="relative h-[200%] w-[200%] origin-top-left scale-50" />
    </div>
  )
}
