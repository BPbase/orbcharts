'use client'

import { useLayoutEffect, useRef } from 'react'
import { useAppearance } from '@/components/layout/useAppearance'
import { mountTerrain } from '../../public/prototypes/field-signals/terrain.js'
import styles from './field-hero.module.css'

export function FieldBackground({ returnLabel }: { returnLabel: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const orb = useRef<HTMLSpanElement>(null)
  const reset = useRef<HTMLButtonElement>(null)
  const { mode, ready } = useAppearance()
  const terrain = useRef<ReturnType<typeof mountTerrain> | null>(null)
  useLayoutEffect(() => {
    if (!ready || !canvas.current || !orb.current) return
    terrain.current = mountTerrain(canvas.current, {
      artworkScale: 2, parallax: false, glowScale: .0336, coreScale: .01079, speed: .6,
      orb: orb.current, resetButton: reset.current,
    })
    return () => terrain.current?.destroy()
  }, [ready])

  // 只重繪靜態曲面，保留光點的動畫進度與拖曳位置。
  useLayoutEffect(() => { terrain.current?.setPalette(mode) }, [mode, ready])

  return (
    <>
      <div className={styles.plate} aria-hidden="true">
        <canvas ref={canvas} />
        <span className={styles.top}>+</span><span className={styles.bottom}>+</span>
      </div>
      <span aria-hidden="true" ref={orb} className={styles.orb} />
      <button type="button" hidden ref={reset} className={styles.reset}>{returnLabel}</button>
    </>
  )
}
