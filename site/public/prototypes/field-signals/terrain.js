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
    fine: [149, 140, 203], bold: [117, 96, 214], ring: '#765be2',
    inner: { fine: [120, 103, 205], bold: [87, 62, 204] },
    fineAlpha: .8, boldAlpha: .85, shading: .64, radialStrength: .6,
  },
  dark: { fine: [116, 102, 187], bold: [172, 148, 255], ring: '#b09cff', fineAlpha: 1, boldAlpha: 1, shading: 0 },
}

function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

/**
 * @param {HTMLCanvasElement} terrain
 * @param {{ palette?: 'light' | 'dark', artworkScale?: number, parallax?: boolean, glowScale?: number, coreScale?: number, speed?: number, orb?: HTMLElement | null }} options
 */
export function mountTerrain(terrain, { palette = 'dark', artworkScale, parallax = true, glowScale = .14, coreScale = 0, speed = 1, orb = null } = {}) {
  let colors = palettes[palette]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const paper = document.createElement('canvas')
  let phase = 0, shift = 0, frame = 0, visible = true

  const hero = terrain.closest('section')
  let position, target, drag, ringTransform
  let start, span
  const ringRadius = index => .15 + index * .15
  const orangeRing = 3
  const arcStart = index => -1.5 + index * .16
  const arcSpan = .58
  const clamp = (value, max) => Math.max(12, Math.min(max - 12, value))
  const listeners = new AbortController()
  if (orb && hero) {
    const point = event => {
      const bounds = hero.getBoundingClientRect()
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    }
    orb.addEventListener('pointerdown', event => {
      if (drag || event.button !== 0 || !position) return
      const cursor = point(event)
      drag = { start: cursor, moved: false, id: event.pointerId, x: position.x - cursor.x, y: position.y - cursor.y }
      orb.setPointerCapture(event.pointerId)
    }, { signal: listeners.signal })
    hero.addEventListener('pointermove', event => {
      if (drag && event.pointerId !== drag.id) return
      if (!drag && !target) return
      const cursor = point(event)
      if (drag && !drag.moved) {
        if (Math.hypot(cursor.x - drag.start.x, cursor.y - drag.start.y) < 4) return
        drag.moved = true
      }
      target = {
        x: clamp(cursor.x + (drag ? drag.x : 22), hero.clientWidth),
        y: clamp(cursor.y + (drag ? drag.y : 22), hero.clientHeight)
      }
      if (drag || reduced.matches) {
        position = { ...target }
        paint()
      }
    }, { signal: listeners.signal })
    orb.addEventListener('lostpointercapture', () => { drag = null }, { signal: listeners.signal })
  }

  function field() {
    if (target) {
      for (const point of [target, position]) {
        point.x = clamp(point.x, hero.clientWidth)
        point.y = clamp(point.y, hero.clientHeight)
      }
    }
    const { ctx: display, w, h } = surface(terrain)
    paper.width = terrain.width
    paper.height = terrain.height
    const ctx = paper.getContext('2d')
    const d = paper.width/w
    ctx.scale(d,d)
    if (artworkScale !== undefined) {
      // Bake the composition into the cached artwork and copy its pixels 1:1.
      ctx.scale(artworkScale, artworkScale)
      display.resetTransform()
    }
    const s = Math.min(w*.50,h*.66)
    ctx.translate(w*.53,h*.53)
    ctx.scale(s,s)
    ctx.transform(.96,-.25,.36,.62,0,0)
    ringTransform = ctx.getTransform()
    // Engraved parallel furrows bend around each band of flattened wheat.
    const samples = 310
    const halfWidth = 1.35
    for(let row=-132;row<=132;row++){
      const y=row/112
      const bold = row % 5 === 0
      const weight = bold ? 'bold' : 'fine'
      const color = colors[weight]
      const inner = colors.inner?.[weight]
      const alpha = (.32 + .40 * (1 - Math.abs(row) / 133)) * (bold ? colors.boldAlpha : colors.fineAlpha)
      const shade = inner ? ctx.createLinearGradient(-halfWidth, 0, halfWidth, 0) : null
      ctx.beginPath()
      for(let k=0;k<=samples;k++){
        const t = k / samples
        const x = (t - .5) * (2 * halfWidth)
        const r=Math.hypot(x,y)
        let lift=0, light=0
        pulse.forEach((v,i)=>{
          const delta=(r-(.15+i*.15))/(.009+v*.00034)
          if (Math.abs(delta) >= 4) return
          lift += .065 * Math.exp(-delta * delta)
          if (shade) {
            // On white, less ink highlights the crest and more ink deepens the inner trough.
            const crest = Math.exp(-(((delta - .14) / .85) ** 2))
            const trough = Math.exp(-(((delta + 1.45) / 1.02) ** 2))
            light += .89 * trough - .83 * crest
          }
        })
        if (shade) {
          // Fade the outer furrows over a wider radius than the inner violet tint.
          const depth = 1 + colors.radialStrength * (1.16 * smoothstep((1.48 - r) / 1.32) - .86)
          const tint = colors.radialStrength * smoothstep((.89 - r) / .7)
          const rgb = tint ? color.map((c, i) => Math.round(c + (inner[i] - c) * tint)) : color
          const opacity = Math.min(1, Math.max(0, alpha * depth * (1 + colors.shading * light)))
          shade.addColorStop(t, `rgba(${rgb},${opacity})`)
        }
        const yy=y-lift+.009*Math.sin(7*x+2*y)+.003*Math.cos(13*x-y)
        if(k===0)ctx.moveTo(x,yy);else ctx.lineTo(x,yy)
      }
      ctx.strokeStyle = shade ?? `rgb(${color})`
      ctx.globalAlpha = shade ? 1 : alpha
      ctx.lineWidth = bold ? .003 : .0018
      ctx.stroke()
    }
    ctx.globalAlpha=1
    pulse.forEach((v,i)=>{
      const radius=ringRadius(i)
      ctx.beginPath();ctx.arc(0,0,radius,0,tau)
      ctx.strokeStyle=i===orangeRing?'#ff9d68':colors.ring
      ctx.lineWidth=.0025;ctx.stroke()
      ctx.beginPath();ctx.arc(0,0,radius,arcStart(i),arcStart(i)+arcSpan)
      ctx.strokeStyle=i===orangeRing?'#ff8742':'#9587ff'
      ctx.lineWidth=.007+v*.00017;ctx.stroke()
    })
    if (orb) {
      // Use the final displayed coordinates, including the canvas compositing scale.
      const composite = terrain.getContext('2d').getTransform().multiply(ringTransform)
      const bounds = terrain.getBoundingClientRect()
      const heroBounds = hero.getBoundingClientRect()
      const inside = angle => {
        const r = ringRadius(orangeRing)
        const point = composite.transformPoint({ x: r*Math.cos(angle), y: r*Math.sin(angle) })
        const x = bounds.left + point.x * bounds.width / terrain.width
        const y = bounds.top + point.y * bounds.height / terrain.height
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
    paint()
  }
  function paint(){
    if (!ringTransform) return
    const ctx=terrain.getContext('2d'),w=terrain.width,h=terrain.height
    ctx.clearRect(0,0,w,h)
    const dx=shift*w*.012
    ctx.drawImage(paper,dx,0)
    const s = Math.min(w*.50,h*.66)
    // Before the first drag, sweep between the two ends of the painted orange accent.
    const a = orb ? start + span * (.5 - .5 * Math.cos(phase * 2)) : phase - .98
    const radiusOnField = ringRadius(orangeRing)
    const point = ringTransform.transformPoint({ x: radiusOnField*Math.cos(a), y: radiusOnField*Math.sin(a) })
    const px = point.x + dx, py = point.y
    if (orb) {
      const scale = terrain.clientWidth / w
      if (!target) {
        const canvasBounds = terrain.getBoundingClientRect()
        const heroBounds = hero.getBoundingClientRect()
        const display = ctx.getTransform().transformPoint({ x: px, y: py })
        position = {
          x: canvasBounds.left - heroBounds.left + display.x * canvasBounds.width / w,
          y: canvasBounds.top - heroBounds.top + display.y * canvasBounds.height / h
        }
      } else if (target && !drag) {
        position.x += (target.x - position.x) * .065
        position.y += (target.y - position.y) * .065
      }
      if (position) {
        orb.style.left = position.x + 'px'
        orb.style.top = position.y + 'px'
        orb.style.setProperty('--orb-radius', s * coreScale * scale + 'px')
        orb.style.setProperty('--halo-radius', s * glowScale * scale + 'px')
      }
      return
    }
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
    phase=time*.00023*speed
    paint();frame=requestAnimationFrame(animate)
  }
  function motion(){cancelAnimationFrame(frame);frame=0;if(visible&&!document.hidden&&!reduced.matches)frame=requestAnimationFrame(animate);else paint()}

  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; motion() })
  observer.observe(terrain)
  reduced.addEventListener('change', motion)
  document.addEventListener('visibilitychange', motion)
  const plate = terrain.parentElement
  function move(e) {
    if (!reduced.matches) shift = (e.offsetX / terrain.clientWidth - .5) * 2
  }
  if (parallax) plate.addEventListener('pointermove', move)
  const resize = new ResizeObserver(field)
  resize.observe(terrain, { box: 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype ? 'device-pixel-content-box' : 'content-box' })
  function setPalette(/** @type {'light' | 'dark'} */ next) {
    if (colors === palettes[next]) return
    colors = palettes[next]
    if (ringTransform) field()
  }
  function destroy() {
    listeners.abort()
    observer.disconnect()
    resize.disconnect()
    reduced.removeEventListener('change', motion)
    document.removeEventListener('visibilitychange', motion)
    plate.removeEventListener('pointermove', move)
    cancelAnimationFrame(frame)
  }
  return { setPalette, destroy }
}
