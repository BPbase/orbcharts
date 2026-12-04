import { prepareCanvasContext, registerCanvasPointerTarget } from '@orbcharts/core'
import type { EventType, Size } from '@orbcharts/core'
import type { HexCell, HexPanel } from './scene'
import { containsHexagon } from './binPanel'

type Emit = (type: EventType, cell: HexCell, event: MouseEvent) => void
type Opacity = (cell: HexCell) => number
interface Renderer {
  update: (panels: HexPanel[], size: Size, radius: number) => void
  draw: (opacity: Opacity) => void
  destroy: () => void
}

export function svgRenderer (root: SVGGElement, emit: Emit): Renderer {
  const ns = 'http://www.w3.org/2000/svg'
  // 此 g 由圖層擁有；核心會在同一個 root 裡掛上切換後的 canvas。
  const group = document.createElementNS(ns, 'g')
  root.appendChild(group)
  let paths: { cell: HexCell, path: SVGPathElement }[] = []
  return {
    update (panels) {
      const fragment = document.createDocumentFragment()
      paths = []
      for (const panel of panels) {
        const viewport = document.createElementNS(ns, 'svg')
        viewport.setAttribute('x', String(panel.left))
        viewport.setAttribute('y', String(panel.top))
        viewport.setAttribute('width', String(panel.width))
        viewport.setAttribute('height', String(panel.height))
        viewport.setAttribute('overflow', 'hidden')
        viewport.setAttribute('pointer-events', 'none')
        for (const cell of panel.cells) {
          const path = document.createElementNS(ns, 'path')
          path.setAttribute('d', panel.path)
          path.setAttribute('transform', `translate(${cell.x},${cell.y})`)
          path.setAttribute('fill', cell.target.color)
          path.setAttribute('pointer-events', 'fill')
          for (const type of ['mouseover', 'mousemove', 'mouseout', 'click'] as const) {
            path.addEventListener(type, event => emit(type, cell, event))
          }
          paths.push({ cell, path })
          viewport.appendChild(path)
        }
        fragment.appendChild(viewport)
      }
      group.replaceChildren(fragment)
    },
    draw (opacity) {
      for (const { path, cell } of paths) path.setAttribute('opacity', String(opacity(cell)))
    },
    destroy () { group.remove() }
  }
}

export function canvasRenderer (canvas: HTMLCanvasElement, emit: Emit): Renderer {
  let panels: HexPanel[] = []
  let size: Size = { width: 0, height: 0 }
  let radius = 0
  let shape: Path2D
  let hovered: HexCell | null = null
  const unregister = registerCanvasPointerTarget<HexCell>(canvas, {
    hitTest (x, y) {
      for (let i = panels.length - 1; i >= 0; i--) {
        const panel = panels[i]
        const dx = x - panel.left
        const dy = y - panel.top
        if (dx < 0 || dy < 0 || dx > panel.width || dy > panel.height) continue
        for (let j = panel.cells.length - 1; j >= 0; j--) {
          const cell = panel.cells[j]
          if (containsHexagon(dx - cell.x, dy - cell.y, radius)) return cell
        }
      }
      return null
    },
    onPointerEvent ({ type, event, hit }) {
      if (type === 'click' && hit) emit('click', hit, event)
      if (type !== 'mousemove' && type !== 'mouseleave') return
      if (hit !== hovered) {
        if (hovered) emit('mouseout', hovered, event)
        if (hit) emit('mouseover', hit, event)
        hovered = hit
      }
      if (hit) emit('mousemove', hit, event)
    }
  })
  return {
    update (next, chartSize, newRadius) {
      panels = next
      size = chartSize
      radius = newRadius
      hovered = null
      if (panels.length) shape = new Path2D(panels[0].path)
    },
    draw (opacity) {
      const ctx = prepareCanvasContext(canvas, size)
      if (!ctx) return
      for (const panel of panels) {
        ctx.save()
        ctx.translate(panel.left, panel.top)
        ctx.beginPath()
        ctx.rect(0, 0, panel.width, panel.height)
        ctx.clip()
        for (const cell of panel.cells) {
          ctx.save()
          ctx.translate(cell.x, cell.y)
          ctx.fillStyle = cell.target.color
          ctx.globalAlpha = opacity(cell)
          ctx.fill(shape)
          ctx.restore()
        }
        ctx.restore()
      }
    },
    destroy: unregister
  }
}
