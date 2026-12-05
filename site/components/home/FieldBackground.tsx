'use client'

import { useEffect, useRef } from 'react'
import { mountTerrain } from '../../public/prototypes/field-signals/terrain.js'
import styles from './field-hero.module.css'

export function FieldBackground() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (canvas.current) return mountTerrain(canvas.current, { parallax: false, glowScale: .024, coreScale: .013, speed: .8 })
  }, [])

  return <div className={styles.plate} aria-hidden="true">
    <canvas ref={canvas} />
    <span className={styles.top}>+</span><span className={styles.bottom}>+</span>
  </div>
}
