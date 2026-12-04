import { prepareCanvasContext, registerCanvasPointerTarget } from '@orbcharts/core'
import type { Size, EventType } from '@orbcharts/core'
import type { CloudWord } from '../wordLayout'

type Emit = (eventName: EventType, word: CloudWord, event: MouseEvent) => void
type Opacity = (word: CloudWord) => number
export interface WordRenderer {
  setWords: (words: CloudWord[], size: Size, family: string) => void
  draw: (opacity: Opacity) => void
  destroy: () => void
}

export function svgRenderer (root: SVGGElement, emit: Emit): WordRenderer {
  const ns = 'http://www.w3.org/2000/svg'
  const measure = document.createElement('canvas').getContext('2d')
  const group = document.createElementNS(ns, 'g')
  root.appendChild(group)
  let labels: { word: CloudWord, label: SVGTextElement }[] = []
  return {
    setWords (words, size, family) {
      const fragment = document.createDocumentFragment()
      labels = words.map(word => {
        const wrapper = document.createElementNS(ns, 'g')
        wrapper.setAttribute('transform', `translate(${word.x},${word.y}) rotate(${word.rotate})`)
        const label = document.createElementNS(ns, 'text')
        label.setAttribute('text-anchor', 'middle')
        if (measure) {
          const box = measureWord(measure, word, family)
          const rect = document.createElementNS(ns, 'rect')
          rect.setAttribute('x', String(box.left))
          rect.setAttribute('y', String(box.top))
          rect.setAttribute('width', String(box.right - box.left))
          rect.setAttribute('height', String(box.bottom - box.top))
          rect.setAttribute('fill', 'transparent')
          wrapper.appendChild(rect)
          label.setAttribute('pointer-events', 'none')
        }
        label.style.fontFamily = family
        label.style.fontSize = word.size + 'px'
        wrapper.style.cursor = 'pointer'
        label.setAttribute('fill', word.datum.color)
        label.textContent = word.text
        for (const type of ['mouseover', 'mousemove', 'mouseout', 'click'] as const) {
          wrapper.addEventListener(type, event => emit(type, word, event))
        }
        wrapper.appendChild(label)
        fragment.appendChild(wrapper)
        return { word, label }
      })
      group.replaceChildren(fragment)
    },
    draw (opacity) {
      for (const { label, word } of labels) label.setAttribute('opacity', String(opacity(word)))
    },
    destroy () { group.remove() }
  }
}

interface HitBox {
  word: CloudWord
  left: number
  right: number
  top: number
  bottom: number
  cos: number
  sin: number
}

function measureWord (ctx: CanvasRenderingContext2D, word: CloudWord, family: string): HitBox {
  ctx.font = `${word.size}px ${family}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const metrics = ctx.measureText(word.text)
  const radians = word.rotate * Math.PI / 180
  return {
    word,
    left: -metrics.actualBoundingBoxLeft, right: metrics.actualBoundingBoxRight,
    top: -metrics.actualBoundingBoxAscent, bottom: metrics.actualBoundingBoxDescent,
    cos: Math.cos(radians), sin: Math.sin(radians)
  }
}

export function containsPoint (box: HitBox, x: number, y: number): boolean {
  const dx = x - box.word.x
  const dy = y - box.word.y
  const localX = dx * box.cos + dy * box.sin
  const localY = dy * box.cos - dx * box.sin
  return localX >= box.left && localX <= box.right && localY >= box.top && localY <= box.bottom
}

export function canvasRenderer (canvas: HTMLCanvasElement, emit: Emit): WordRenderer {
  let boxes: HitBox[] = []
  let size: Size = { width: 0, height: 0 }
  let family = 'sans-serif'
  let hover: CloudWord | null = null
  const unregister = registerCanvasPointerTarget<CloudWord>(canvas, {
    hitTest (x, y) {
      for (let i = boxes.length - 1; i >= 0; i--) {
        if (containsPoint(boxes[i], x, y)) return boxes[i].word
      }
      return null
    },
    onPointerEvent ({ type, event, hit }) {
      if (type === 'click' && hit) emit('click', hit, event)
      if (type !== 'mousemove' && type !== 'mouseleave') return
      if (hover?.datum.id !== hit?.datum.id) {
        if (hover) emit('mouseout', hover, event)
        if (hit) emit('mouseover', hit, event)
      }
      hover = hit
      if (hit) emit('mousemove', hit, event)
    }
  })
  return {
    setWords (words, nextSize, fontFamily) {
      hover = null
      size = nextSize
      family = fontFamily
      const ctx = canvas.getContext('2d')
      boxes = ctx ? words.map(word => measureWord(ctx, word, family)) : []
    },
    draw (opacity) {
      const ctx = prepareCanvasContext(canvas, size)
      if (!ctx) return
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      for (const { word, cos, sin } of boxes) {
        ctx.save()
        ctx.transform(cos, sin, -sin, cos, word.x, word.y)
        ctx.font = `${word.size}px ${family}`
        ctx.fillStyle = word.datum.color
        ctx.globalAlpha = opacity(word)
        ctx.fillText(word.text, 0, 0)
        ctx.restore()
      }
    },
    destroy: unregister
  }
}
