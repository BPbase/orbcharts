// The same six observations drive the widths of the field bands and the bar heights.
export const pulse = [32, 56, 44, 92, 68, 40]
export const tau = Math.PI * 2
export function surface(canvas) {
  const {width:w,height:h} = canvas.getBoundingClientRect()
  const d = Math.min(devicePixelRatio, 2)
  canvas.width = Math.round(w*d)
  canvas.height = Math.round(h*d)
  const ctx = canvas.getContext('2d')
  ctx.scale(d,d)
  return {ctx,w,h}
}

const palettes = {
  light: {
    fine: [149, 140, 203], bold: [117, 96, 214], ring: '#846be9',
    inner: { fine: [120, 103, 205], bold: [87, 62, 204] },
    fineAlpha: .68 * 1.55, boldAlpha: .85 * 1.55, shading: .64, radialStrength: .6,
    orbit: '#e54d08', accent: '#cf4000',
  },
  dark: {
    fine: [116, 102, 187], bold: [172, 148, 255], ring: '#b09cff',
    fineAlpha: 1, boldAlpha: 1, shading: 0,
    orbit: '#ff9d68', accent: '#ff8742',
  },
}

function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

// The ray and sample offsets are measured from the projected orbit centre in CSS pixels.
// Its influence widens up to the orb, then continues to the edge of the canvas.
export function createSweep(vx, vy, reach, elapsed, dt) {
  const length = Math.hypot(vx, vy)
  const ux = vx / Math.max(1, length), uy = vy / Math.max(1, length)
  const rise = 1 - Math.exp(-dt / 320), fall = 1 - Math.exp(-dt / 1070)
  const lead = smoothstep((elapsed - 420) / 680)
  return (dx, dy, height) => {
    const along = dx * ux + dy * uy
    const breadth = reach * (.72 + .28 * Math.min(1, Math.max(0, along) / Math.max(1, length)))
    const distance = along < 0 ? Math.hypot(dx, dy) : Math.abs(dx * uy - dy * ux)
    const target = length < 1 ? 0 : lead * smoothstep((1 - distance / breadth) / .78)
    const next = height + (target - height) * (target > height ? rise : fall)
    return !target && next < .0005 ? 0 : next
  }
}

const sweepInterval = 1000 / 30
const samples = 310
const halfWidth = 1.35
const maxLift = .07 // .065 per crest, with room for overlapping tails
const primaryWave = .009
const secondaryWave = .003

// The sweep interpolates between the baseline and the fully raised surface.
export function visibleSamples(y, matrix, width, height) {
  const displacement = maxLift + primaryWave + secondaryWave
  let left = -halfWidth, right = halfWidth
  function clip(slope, offset, vertical, size) {
    // Reserve room for stroke joins and antialiasing in canvas pixels.
    const pad = displacement * Math.abs(vertical) + .015 * Math.hypot(slope, vertical) + 2
    if (slope === 0) return offset >= -pad && offset <= size + pad
    const start = (-pad - offset) / slope
    const end = (size + pad - offset) / slope
    left = Math.max(left, Math.min(start, end))
    right = Math.min(right, Math.max(start, end))
    return left <= right
  }
  const { a, b, c, d, e, f } = matrix
  if (!clip(a, c*y + e, c, width) || !clip(b, d*y + f, d, height)) return null
  // Round outwards so a line crossing the edge keeps both endpoints.
  const first = Math.floor((left / (2 * halfWidth) + .5) * samples)
  const last = Math.ceil((right / (2 * halfWidth) + .5) * samples)
  return { first, last }
}

// Find the nearest position on the visible, projected arc in CSS pixels.
// A coarse pass also handles a cursor dragged well outside the ellipse.
export function nearestProgress(pointAt, cursor) {
  const distance = t => {
    const p = pointAt(t)
    return (p.x - cursor.x) ** 2 + (p.y - cursor.y) ** 2
  }
  const steps = 24
  let best = 0, min = distance(0)
  for (let i = 1; i <= steps; i++) {
    const d = distance(i / steps)
    if (d < min) { best = i / steps; min = d }
  }
  let lo = Math.max(0, best - 1 / steps), hi = Math.min(1, best + 1 / steps)
  for (let i = 0; i < 18; i++) {
    const third = (hi - lo) / 3
    if (distance(lo + third) < distance(hi - third)) hi -= third
    else lo += third
  }
  const t = (lo + hi) / 2
  return distance(t) < min ? t : best
}

// Invert the cosine sweep without losing the direction of travel.
export function phaseAt(progress, phase) {
  const angle = Math.acos(1 - 2 * progress) / 2
  return phase > Math.PI / 2 ? Math.PI - angle : angle
}

/**
 * @param {HTMLCanvasElement} terrain
 * @param {{ palette?: 'light' | 'dark', artworkScale?: number, parallax?: boolean, glowScale?: number, coreScale?: number, speed?: number, orbitScale?: number, sweepWidth?: number, orb?: HTMLElement | null, resetButton?: HTMLButtonElement | null }} options
 */
export function mountTerrain(terrain, {
  palette = 'dark', artworkScale, parallax = true, glowScale = .14, coreScale = 0,
  speed = 1, orbitScale = 1, sweepWidth = 0, orb = null, resetButton = null,
} = {}) {
  let colors = palettes[palette]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const paper = document.createElement('canvas')
  let phase = 0, shift = 0, frame = 0, visible = true
  let elapsed = 0, budget = 0, sinceDraw = 0, drawSweep = null
  let rows = new Map()

  const hero = terrain.closest('section')
  let position, drag, ringTransform, pointAt
  let lastTime, freeTarget = null, hover = null
  const progress = () => .5 - .5 * Math.cos(phase * 2)
  const release = () => { hover = null }
  let start, span
  const ringRadius = index => .15 + index * .15
  // The homepage orbits outside the last crest. Keep the six-ring prototype intact.
  const orangeRing = orb ? pulse.length - 1 : 3
  const orbitRadius = ringRadius(orangeRing) * orbitScale
  const arcStart = index => -1.5 + index * .16
  const arcSpan = .58
  const clamp = (value, max) => Math.max(12, Math.min(max - 12, value))
  const listeners = new AbortController()
  if (orb && hero) {
    const point = event => {
      const bounds = hero.getBoundingClientRect()
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    }
    const options = { signal: listeners.signal }
    resetButton?.addEventListener('click', () => {
      freeTarget = drag = null
      release()
      resetButton.hidden = true
      paint()
    }, options)
    hero.addEventListener('pointerleave', release, options)
    window.addEventListener('blur', release, options)
    window.addEventListener('scroll', release, { ...options, passive: true, capture: true })
    orb.addEventListener('pointerdown', event => {
      if (drag || event.button !== 0 || !position) return
      release()
      const cursor = point(event)
      drag = { start: cursor, moved: false, id: event.pointerId, x: position.x - cursor.x, y: position.y - cursor.y }
      orb.setPointerCapture(event.pointerId)
    }, options)
    hero.addEventListener('pointermove', event => {
      if (!position || (drag && event.pointerId !== drag.id)) return
      if (!drag && (event.pointerType !== 'mouse' || event.buttons)) return release()
      const cursor = point(event)
      if (!drag && !freeTarget) {
        if (reduced.matches) return
        // Use a wider exit radius so the orb doesn't flicker between modes.
        const distance = Math.hypot(cursor.x - position.x, cursor.y - position.y)
        hover = distance <= (hover === null ? 80 : 120) ? nearestProgress(pointAt, cursor) : null
        return
      }
      if (drag && !drag.moved) {
        if (Math.hypot(cursor.x - drag.start.x, cursor.y - drag.start.y) < 4) return
        drag.moved = true
        if (resetButton) resetButton.hidden = false
      }
      // Once dragged off the orbit, follow beside the pointer after release.
      freeTarget = {
        x: clamp(cursor.x + (drag ? drag.x : 22), hero.clientWidth),
        y: clamp(cursor.y + (drag ? drag.y : 22), hero.clientHeight)
      }
      if (drag || reduced.matches) {
        position = { ...freeTarget }
        paint()
      }
    }, options)
    orb.addEventListener('lostpointercapture', event => {
      if (event.pointerId !== drag?.id) return
      drag = null
    }, options)
  }

  function drawRings(ctx, orbitWidth) {
    ctx.globalAlpha = 1
    pulse.forEach((v, i) => {
      // Only the standalone prototype outlines all six bands.
      if (orb && i !== orangeRing) return
      const radius = i === orangeRing ? orbitRadius : ringRadius(i)
      ctx.beginPath()
      ctx.arc(0, 0, radius, 0, tau)
      ctx.strokeStyle = i === orangeRing ? colors.orbit : colors.ring
      ctx.lineWidth = i === orangeRing ? orbitWidth : .0025
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, radius, arcStart(i), arcStart(i) + arcSpan)
      ctx.strokeStyle = i === orangeRing ? colors.accent : '#9587ff'
      ctx.lineWidth = .007 + v * .00017
      ctx.stroke()
    })
  }

  function field() {
    release()
    if (freeTarget) {
      for (const p of [freeTarget, position]) {
        p.x = clamp(p.x, hero.clientWidth)
        p.y = clamp(p.y, hero.clientHeight)
      }
    }
    const { ctx: display, w, h } = surface(terrain)
    if (!w || !h) return
    const sweeping = orb && !parallax && sweepWidth > 0 && !reduced.matches
    // Keep the static version and the parallax prototype on a cached bitmap.
    paper.width = sweeping ? 0 : terrain.width
    paper.height = sweeping ? 0 : terrain.height
    const ctx = sweeping ? display : paper.getContext('2d')
    const d = terrain.width/w
    ctx.resetTransform()
    ctx.scale(d,d)
    if (artworkScale !== undefined) {
      ctx.scale(artworkScale, artworkScale)
      if (!sweeping) display.resetTransform()
    }
    const s = Math.min(w*.50,h*.66)
    // On white, keep the orbit legible even when the artwork shrinks on mobile.
    const scale = s * (artworkScale ?? 1)
    const orbitWidth = colors === palettes.light && scale > 0 ? Math.max(.0025, 1.8 / scale) : .0025
    ctx.translate(w*.53,h*.53)
    ctx.scale(s,s)
    ctx.transform(.96,-.25,.36,.62,0,0)
    ringTransform = ctx.getTransform()
    if (sweeping) display.resetTransform()
    let composite
    if (orb) {
      // Use the final displayed coordinates, including the canvas compositing scale.
      const bounds = terrain.getBoundingClientRect()
      const heroBounds = hero.getBoundingClientRect()
      const displayScale = display.getTransform()
      composite = new DOMMatrix()
        .translate(bounds.left - heroBounds.left, bounds.top - heroBounds.top)
        .scale(bounds.width / terrain.width, bounds.height / terrain.height)
        .multiply(displayScale).multiply(ringTransform)
      const r = orbitRadius
      const atAngle = angle => {
        const x = r * Math.cos(angle), y = r * Math.sin(angle)
        return {
          x: composite.a*x + composite.c*y + composite.e + shift * bounds.width * .012 * displayScale.a,
          y: composite.b*x + composite.d*y + composite.f
        }
      }
      pointAt = t => atAngle(start + t * span)
      const inside = angle => {
        const p = atAngle(angle)
        const x = p.x + heroBounds.left, y = p.y + heroBounds.top
        return x > Math.max(bounds.left, heroBounds.left)+12 && x < Math.min(bounds.right, heroBounds.right)-12 &&
          y > Math.max(bounds.top, heroBounds.top)+12 && y < Math.min(bounds.bottom, heroBounds.bottom)-12
      }
      start = arcStart(orangeRing) + .012
      span = arcSpan - .024
      if (![start, start+span/2, start+span].every(inside)) {
        // On cropped displays the thick accent can be offscreen. Stay on the visible orange ring.
        let run = 0, best = 0
        for (let i=0; i<720; i++) {
          run = inside(i*tau/360) ? Math.min(360, run+1) : 0
          if (run > best) { best = run; start = (i-run+1)*tau/360 }
        }
        span = Math.max(0, best-1)*tau/360
      }
    }
    // Match samples by row and column so a palette change or resize preserves the sweep.
    const previous = rows
    rows = new Map()
    for (let row = -132; row <= 132; row++) {
      const y = row / 112
      const range = parallax ? { first: 0, last: samples }
        : visibleSamples(y, ringTransform, terrain.width, terrain.height)
      if (!range) continue
      const { first, last } = range
      const old = previous.get(row)
      const bold = row % 5 === 0
      const weight = bold ? 'bold' : 'fine'
      const color = colors[weight]
      const inner = colors.inner?.[weight]
      const alpha = (.32 + .40 * (1 - Math.abs(row) / 133)) * (bold ? colors.boldAlpha : colors.fineAlpha)
      const points = []
      for (let k = first; k <= last; k++) {
        const t = k / samples
        const x = (t - .5) * (2 * halfWidth)
        const r = Math.hypot(x, y)
        let lift = 0, light = 0
        pulse.forEach((v, i) => {
          const delta = (r - ringRadius(i)) / (.009 + v * .00034)
          if (Math.abs(delta) >= 4) return
          lift += .065 * Math.exp(-delta * delta)
          if (inner) {
            const crest = Math.exp(-(((delta - .14) / .85) ** 2))
            const trough = Math.exp(-(((delta + 1.45) / 1.02) ** 2))
            light += .89 * trough - .83 * crest
          }
        })
        const point = {
          t, x, shape: -lift + primaryWave * Math.sin(7*x + 2*y) + secondaryWave * Math.cos(13*x - y),
          height: sweeping ? old?.points[k - old.first]?.height ?? 0 : 1,
        }
        if (sweeping) {
          point.dx = composite.a*x + composite.c*y
          point.dy = composite.b*x + composite.d*y
        }
        if (inner) {
          const depth = 1 + colors.radialStrength * (1.16 * smoothstep((1.48 - r) / 1.32) - .86)
          const tint = colors.radialStrength * smoothstep((.89 - r) / .7)
          const rgb = tint ? color.map((c, i) => Math.round(c + (inner[i] - c) * tint)) : color
          point.rgb = `rgba(${rgb},`
          point.base = alpha * depth
          point.relief = colors.shading * light
          point.flat = `${point.rgb}${point.base})`
        }
        points.push(point)
      }
      const line = { first, points, y, alpha, color: `rgb(${color})`, width: bold ? .003 : .0018 }
      if (sweeping) rows.set(row, line)
      else drawRow(ctx, line)
    }
    const reach = Math.min(w, h) * sweepWidth
    drawSweep = sweeping ? dt => {
      const update = createSweep(position.x - composite.e, position.y - composite.f, reach, elapsed, dt)
      display.save()
      display.clearRect(0, 0, terrain.width, terrain.height)
      display.setTransform(ringTransform)
      for (const line of rows.values()) drawRow(display, line, update)
      drawRings(display, orbitWidth)
      display.restore()
    } : null
    if (!sweeping) drawRings(ctx, orbitWidth)
    paint(true)
    drawSweep?.(0)
  }

  function drawRow(ctx, line, update) {
    const { points, y } = line
    const shade = colors.inner ? ctx.createLinearGradient(-halfWidth, 0, halfWidth, 0) : null
    ctx.beginPath()
    let previousShaded = false
    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      if (update) p.height = update(p.dx, p.dy, p.height)
      const yy = y + p.shape * p.height
      if (i === 0) ctx.moveTo(p.x, yy)
      else ctx.lineTo(p.x, yy)
      if (!shade) continue
      // Sample the flat gradient sparsely, keeping both edges of every shaded crest.
      const relief = p.relief * p.height
      const shaded = !update || Math.abs(relief) > .002
      if (shaded && !previousShaded && i > 0 && (i - 1) % 5 !== 0) {
        shade.addColorStop(points[i-1].t, points[i-1].flat)
      }
      if (shaded || previousShaded || i % 5 === 0 || i === points.length - 1) {
        shade.addColorStop(p.t, shaded ? `${p.rgb}${Math.min(1, p.base * (1 + relief))})` : p.flat)
      }
      previousShaded = shaded
    }
    ctx.strokeStyle = shade ?? line.color
    ctx.globalAlpha = shade ? 1 : line.alpha
    ctx.lineWidth = line.width
    ctx.stroke()
  }

  function paint(redraw = false){
    if (!ringTransform) return
    const ctx=terrain.getContext('2d'),w=terrain.width,h=terrain.height
    const dx=shift*w*.012
    if (!drawSweep && (redraw || !orb || parallax)) {
      ctx.clearRect(0,0,w,h)
      ctx.drawImage(paper,dx,0)
    }
    const s = Math.min(w*.50,h*.66)
    if (orb) {
      if (!drag && !freeTarget) position = pointAt(progress())
      orb.style.left = position.x + 'px'
      orb.style.top = position.y + 'px'
      if (redraw) {
        const scale = terrain.clientWidth / w
        orb.style.setProperty('--orb-radius', Math.max(2.75, s * coreScale * scale) + 'px')
        orb.style.setProperty('--halo-radius', Math.max(10, s * glowScale * scale) + 'px')
      }
      return
    }
    const a = phase - .98
    const radiusOnField = orbitRadius
    const point = ringTransform.transformPoint({ x: radiusOnField*Math.cos(a), y: radiusOnField*Math.sin(a) })
    const px = point.x + dx, py = point.y
    const radius = s * glowScale
    const glow=ctx.createRadialGradient(px,py,0,px,py,radius)
    glow.addColorStop(0,'#fff3cd');glow.addColorStop(.12,'#ffae66');glow.addColorStop(.38,'#ff874268');glow.addColorStop(1,'#ff874200')
    ctx.fillStyle=glow;ctx.fillRect(px-radius,py-radius,radius*2,radius*2)
    if (coreScale > 0) {
      const core = s * coreScale
      const light = ctx.createRadialGradient(px-core*.3, py-core*.3, 0, px, py, core)
      light.addColorStop(0, '#fff3cd')
      light.addColorStop(1, '#ff984f')
      ctx.fillStyle = light
      ctx.beginPath()
      ctx.arc(px, py, core, 0, tau)
      ctx.fill()
    }
  }
  function animate(time){
    if(!visible || reduced.matches || document.hidden){frame=0;return}
    const dt = lastTime === undefined ? 0 : Math.min(64, time - lastTime)
    lastTime = time
    if (!orb) phase = time * .00023 * speed
    else if (!drag && pointAt) {
      if (freeTarget) {
        // Match the original 6.5% per frame at 60 Hz on any refresh rate.
        const blend = 1 - Math.pow(1 - .065, dt * 60 / 1000)
        position.x += (freeTarget.x - position.x) * blend
        position.y += (freeTarget.y - position.y) * blend
      } else if (hover !== null) {
        // Ease along the curve, never across the chord between two points.
        const t = progress()
        phase = phaseAt(t + (hover - t) * (1 - Math.exp(-dt / 180)), phase)
      } else {
        phase = (phase + dt * .00023 * speed) % Math.PI
      }
    }
    paint()
    if (drawSweep) {
      elapsed += dt
      budget += dt
      sinceDraw += dt
      if (budget >= sweepInterval) {
        drawSweep(sinceDraw)
        sinceDraw = 0
        budget %= sweepInterval
      }
    }
    frame = requestAnimationFrame(animate)
  }
  function motion(){
    cancelAnimationFrame(frame)
    frame = 0
    lastTime = undefined
    release()
    if (visible && !document.hidden && !reduced.matches) frame = requestAnimationFrame(animate)
  }
  function motionPreferenceChanged() {
    if (sweepWidth > 0 && ringTransform) {
      elapsed = budget = sinceDraw = 0
      field()
    }
    motion()
  }

  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; motion() })
  observer.observe(terrain)
  reduced.addEventListener('change', motionPreferenceChanged)
  document.addEventListener('visibilitychange', motion)
  const plate = terrain.parentElement
  function move(e) {
    if (!reduced.matches) shift = (e.offsetX / terrain.clientWidth - .5) * 2
  }
  if (parallax) plate.addEventListener('pointermove', move)
  const resize = new ResizeObserver(field)
  resize.observe(terrain, { box: 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype ? 'device-pixel-content-box' : 'content-box' })
  // Above 1920px the canvas recentres without changing its own dimensions.
  if (orb && hero) resize.observe(hero)
  function setPalette(/** @type {'light' | 'dark'} */ next) {
    if (colors === palettes[next]) return
    colors = palettes[next]
    if (ringTransform) field()
  }
  function destroy() {
    listeners.abort()
    observer.disconnect()
    resize.disconnect()
    reduced.removeEventListener('change', motionPreferenceChanged)
    document.removeEventListener('visibilitychange', motion)
    plate.removeEventListener('pointermove', move)
    cancelAnimationFrame(frame)
  }
  return { setPalette, destroy }
}
