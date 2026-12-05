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

export function mountTerrain(terrain, { parallax = true, glowScale = .14, coreScale = 0, speed = 1 } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const paper = document.createElement('canvas')
  let phase = 0, shift = 0, frame = 0, visible = true

  function field() {
    const {w,h} = surface(terrain)
    paper.width = terrain.width
    paper.height = terrain.height
    const ctx = paper.getContext('2d')
    const d = paper.width/w
    ctx.scale(d,d)
    const s = Math.min(w*.50,h*.66)
    ctx.translate(w*.53,h*.53)
    ctx.scale(s,s)
    ctx.transform(.96,-.25,.36,.62,0,0)
    // Engraved parallel furrows bend around each band of flattened wheat.
    for(let row=-132;row<=132;row++){
      const y=row/112
      ctx.beginPath()
      for(let k=0;k<=310;k++){
        const x=(k/310-.5)*2.7
        const r=Math.hypot(x,y)
        let lift=0
        pulse.forEach((v,i)=>{
          const delta=(r-(.15+i*.15))/(.009+v*.00034)
          if(Math.abs(delta)<4) lift+=.065*Math.exp(-delta*delta)
        })
        const yy=y-lift+.009*Math.sin(7*x+2*y)+.003*Math.cos(13*x-y)
        if(k===0)ctx.moveTo(x,yy);else ctx.lineTo(x,yy)
      }
      ctx.strokeStyle=row%5===0?'#ac94ff':'#7466bb'
      ctx.globalAlpha=.32+.40*(1-Math.abs(row)/133)
      ctx.lineWidth=row%5===0?.003:.0018
      ctx.stroke()
    }
    ctx.globalAlpha=1
    pulse.forEach((v,i)=>{
      const radius=.15+i*.15
      ctx.beginPath();ctx.arc(0,0,radius,0,tau)
      ctx.strokeStyle=i===3?'#ff9d68':'#b09cff'
      ctx.lineWidth=.0025;ctx.stroke()
      ctx.beginPath();ctx.arc(0,0,radius,-1.5+i*.16,-.92+i*.16)
      ctx.strokeStyle=i===3?'#ff8742':'#9587ff'
      ctx.lineWidth=.007+v*.00017;ctx.stroke()
    })
    paint()
  }
  function paint(){
    const ctx=terrain.getContext('2d'),w=terrain.width,h=terrain.height
    ctx.clearRect(0,0,w,h)
    const dx=shift*w*.012
    ctx.drawImage(paper,dx,0)
    const s=Math.min(w*.50,h*.66), a=phase-.98
    const x=.60*Math.cos(a),y=.60*Math.sin(a)
    const px=w*.53+s*(.96*x+.36*y)+dx,py=h*.53+s*(-.25*x+.62*y)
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
  resize.observe(terrain)
  return () => {
    observer.disconnect()
    resize.disconnect()
    reduced.removeEventListener('change', motion)
    document.removeEventListener('visibilitychange', motion)
    plate.removeEventListener('pointermove', move)
    cancelAnimationFrame(frame)
  }
}
