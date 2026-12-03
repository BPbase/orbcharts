import { isDom } from "./commonUtils";

export function createSVG (className?: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
  svg.setAttribute('xmls', 'http://www.w3.org/2000/svg')
  svg.setAttribute('version', '1.1')
  svg.style.position = 'absolute'
  if (className) {
    svg.classList.add(className)
  }
  return svg
}

export function createCanvasElement (className?: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.style.position = 'absolute'
  if (className) {
    canvas.classList.add(className)
  }
  return canvas
}

export function createSVGGroup(className?: string): SVGGElement {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  if (className) {
    g.classList.add(className)
  }
  return g
}

export function createCanvas(className?: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  if (className) {
    canvas.classList.add(className)
  }
  return canvas
}

export function createDiv(className?: string): HTMLDivElement {
  const div = document.createElement('div')
  if (className) {
    div.classList.add(className)
  }
  return div
}

// 清空 element 底下所有元素
export function removeElementChildren(el: HTMLElement | Element) {
  if (isDom(el)) {
    while (el.firstChild) {
      el.removeChild(el.firstChild)
    }
  }
}
/**
 * canvas layer 繪製前呼叫：依 CSS 尺寸 × devicePixelRatio 設定像素緩衝區（尺寸有變才重設），
 * 清空畫面並套用 devicePixelRatio 縮放，回傳可直接以 CSS 像素座標繪製的 2D context。
 * （core 只維護 canvas 的 CSS 尺寸；像素緩衝區在此設定，避免 core 調整尺寸時清空已繪製的內容）
 */
export function prepareCanvasContext (canvas: HTMLCanvasElement, size: { width: number, height: number }): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return null
  }
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1
  const pixelWidth = Math.max(0, Math.round(size.width * dpr))
  const pixelHeight = Math.max(0, Math.round(size.height * dpr))
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth
    canvas.height = pixelHeight
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}
