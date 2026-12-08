'use client'

import { useEffect, useRef } from 'react'
import { mountTerrain } from '../../public/prototypes/field-signals/terrain.js'
import styles from './field-hero.module.css'

export function FieldBackground() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const orb = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (canvas.current && orb.current) return mountTerrain(canvas.current, { artworkScale: 2, parallax: false, glowScale: .024, coreScale: .013, speed: .6, orb: orb.current })
  }, [])

  return <><div className={styles.plate} aria-hidden="true">
    <canvas ref={canvas} />
    <span className={styles.top}>+</span><span className={styles.bottom}>+</span>
  </div><span aria-hidden="true" ref={orb} className={styles.orb} /></>
}
