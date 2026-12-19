import { createHighlightMotion } from '../../../../../../shared/highlightMotion'
import * as d3 from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext, validateObject } from '@orbcharts/core'
import type { LayerSetupProps, Theme } from '@orbcharts/core'
import type { PartitionPlotExtendContext as Context, PartitionPlotPluginParams as Plugin, PartitionPlotLiquidFillParams } from '../types'
import type { ComputedDatumSeries } from '../../../types/ComputedData'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { DEFAULT_LIQUID_FILL_PARAMS } from '../defaults'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { createNumberFormatter } from '../../../utils/format'
import { getDatumColor, createUniID } from '../../../utils/orbchartsUtils'
import { calcLiquidRatio, liquidWavePath, circlePath, interpolateLevel } from '../liquidFill'

const pluginName = 'PartitionPlot'
const layerName = 'LiquidFill'
// 外框半徑占容器的比例（同 ProgressRing）、液體圓占外框的比例、外框線寬占外框半徑的比例
const OUTER_RATIO = 0.425
const LIQUID_RATIO = 0.88
const STROKE_RATIO = 0.04

// 一個水球（一個 series）的狀態
interface Ball {
  key: string
  datum: ComputedDatumSeries
  cx: number
  cy: number
  outerRadius: number
  radius: number
  ratio: number
  // 補間中的水位
  fromLevel: number
  toLevel: number
  color: string
  labelColor: string
  labelInnerColor: string
  label: string
  fontSize: number
  members: ComputedDatumSeries[]
}

/**
 * 水球圖：每個 series 一個圓形容器，水位為顯示中的正數總和 / targetValue（同 ProgressRing），波浪持續移動。
 * svg 與 canvas 版共用幾何（liquidFill.ts）、動畫與事件；文字在水面上下以不同顏色顯示
 */
export const LiquidFill = defineLayer<Context, Plugin, PartitionPlotLiquidFillParams>({
  name: layerName,
  defaultParams: DEFAULT_LIQUID_FILL_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: params => validateObject(params, {
    targetValue: { toBe: 'positive number', test: (v: any) => Number.isFinite(v) && v > 0 },
    waveAmplitude: { toBe: 'number >= 0', test: (v: any) => Number.isFinite(v) && v >= 0 },
    waveCount: { toBe: 'positive number', test: (v: any) => Number.isFinite(v) && v > 0 },
    waveDuration: { toBe: 'number >= 0', test: (v: any) => Number.isFinite(v) && v >= 0 },
    labelVisible: { toBeTypes: ['boolean'] }
  }),
  setup: { svg: setup, canvas: setup }
})

function setup (props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, PartitionPlotLiquidFillParams>) {
  const { context } = props
  const svg = 'svgG' in props ? d3.select(props.svgG).append('g') : null
  const canvas = 'canvas' in props ? props.canvas : null
  const destroy$ = new Subject<void>()
  const clipIdPrefix = createUniID(pluginName, layerName, 'clip')

  let size = { width: 0, height: 0 }
  let balls: Ball[] = []
  let params: PartitionPlotLiquidFillParams = DEFAULT_LIQUID_FILL_PARAMS
  // 水位補間
  let levelStart = 0
  let levelDuration = 0
  let levelEase: (t: number) => number = t => t
  const motion = createHighlightMotion(() => draw(d3.now()))
  let timer: d3.Timer | null = null

  const emit = (eventName: CanvasHoverEventName, ball: Ball, event: MouseEvent) => {
    context.eventTrigger$.next({ eventName, pluginName, layerName, target: ball.datum, data: { highlightMembers: ball.members }, event })
  }

  // 目前時間的水位與波浪位移
  function frameState (now: number) {
    const t = levelDuration > 0 ? levelEase(Math.min(1, (now - levelStart) / levelDuration)) : 1
    const phase = params.waveDuration > 0 ? (now / params.waveDuration) % 1 : 0
    return { t, phase, levelDone: t >= 1 }
  }

  function wavePathOf (ball: Ball, t: number, phase: number) {
    return liquidWavePath({
      radius: ball.radius,
      level: interpolateLevel(ball.fromLevel, ball.toLevel, t),
      amplitude: params.waveAmplitude * ball.radius,
      waveCount: params.waveCount,
      phase
    })
  }

  function ballOpacity(ball: Ball) {
    return ball.members.reduce((alpha, d) => Math.max(alpha, motion.getOpacity(d.id)), 0)
  }

  function drawSvg (t: number, phase: number) {
    if (!svg) return
    const groups = svg.selectAll<SVGGElement, Ball>('g.liquid').data(balls, b => b.key)
      .join(enter => {
        const g = enter.append('g').classed('liquid', true).style('cursor', 'pointer')
        const defs = g.append('defs')
        defs.append('clipPath').classed('circle-clip', true).append('path')
        defs.append('clipPath').classed('wave-clip', true).append('path')
        g.append('circle').classed('outline', true).attr('fill', 'transparent')
        g.append('text').classed('label-outer', true)
        g.append('g').classed('liquid-body', true).append('path').classed('wave', true)
        g.append('g').classed('label-inner-clip', true).append('text').classed('label-inner', true)
        g.selectAll('text').attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
          .attr('font-family', 'sans-serif').style('pointer-events', 'none')
        return g
      })
      .attr('transform', b => `translate(${b.cx},${b.cy})`)
      .attr('opacity', b => ballOpacity(b))
    groups.each(function (b, i) {
      const g = d3.select(this)
      const circleClipId = `${clipIdPrefix}-circle-${i}`
      const waveClipId = `${clipIdPrefix}-wave-${i}`
      const wave = wavePathOf(b, t, phase)
      g.select('clipPath.circle-clip').attr('id', circleClipId).select('path').attr('d', circlePath(b.radius))
      g.select('clipPath.wave-clip').attr('id', waveClipId).attr('clip-path', `url(#${circleClipId})`)
        .select('path').attr('d', wave)
      g.select('circle.outline').attr('r', b.outerRadius).attr('stroke', b.color)
        .attr('stroke-width', b.outerRadius * STROKE_RATIO)
      g.select('g.liquid-body').attr('clip-path', `url(#${circleClipId})`)
        .select('path.wave').attr('d', wave).attr('fill', b.color)
      g.select('text.label-outer').text(params.labelVisible ? b.label : '')
        .attr('fill', b.labelColor).attr('font-size', b.fontSize)
      g.select('g.label-inner-clip').attr('clip-path', `url(#${waveClipId})`)
        .select('text.label-inner').text(params.labelVisible ? b.label : '')
        .attr('fill', b.labelInnerColor).attr('font-size', b.fontSize)
    })
    groups.on('mouseover mousemove mouseout click', (event: MouseEvent, b) => emit(event.type as CanvasHoverEventName, b, event))
  }

  function drawCanvas (t: number, phase: number) {
    if (!canvas) return
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx) return
    for (const b of balls) {
      const wave = new Path2D(wavePathOf(b, t, phase))
      const circle = new Path2D(circlePath(b.radius))
      ctx.save()
      ctx.translate(b.cx, b.cy)
      ctx.globalAlpha = ballOpacity(b)
      // 外框
      ctx.beginPath()
      ctx.arc(0, 0, b.outerRadius, 0, Math.PI * 2)
      ctx.strokeStyle = b.color
      ctx.lineWidth = b.outerRadius * STROKE_RATIO
      ctx.stroke()
      // 液體（以圓裁切）
      ctx.save()
      ctx.clip(circle)
      ctx.fillStyle = b.color
      ctx.fill(wave)
      ctx.restore()
      if (params.labelVisible && b.label) {
        ctx.font = `${b.fontSize}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = b.labelColor
        ctx.fillText(b.label, 0, 0)
        // 水面下的文字（以圓與波浪裁切）
        ctx.save()
        ctx.clip(circle)
        ctx.clip(wave)
        ctx.fillStyle = b.labelInnerColor
        ctx.fillText(b.label, 0, 0)
        ctx.restore()
      }
      ctx.restore()
    }
  }

  function draw (now: number) {
    const { t, phase, levelDone } = frameState(now)
    drawSvg(t, phase)
    drawCanvas(t, phase)
    return levelDone
  }

  // 有波浪動畫或水位補間時以 d3.timer 逐幀繪製，否則只畫一次
  function start () {
    timer?.stop()
    timer = null
    const now = d3.now()
    const levelDone = draw(now)
    if (params.waveDuration > 0 || !levelDone) {
      timer = d3.timer(() => {
        const done = draw(d3.now())
        if (done && params.waveDuration <= 0) {
          timer?.stop()
          timer = null
        }
      })
    }
  }

  const events = canvas && bindCanvasHoverEvents<Ball>({
    canvas, emit, isSameTarget: (a, b) => a.key === b.key,
    // 由後往前找（後畫的在上層）
    hitTest: (x, y) => balls.slice().reverse().find(b => Math.hypot(x - b.cx, y - b.cy) <= b.outerRadius) ?? null
  })

  combineLatest([context.seriesHighlight$, props.pluginParams$]).pipe(takeUntil(destroy$))
    .subscribe(([rows, plugin]) => motion.update(rows.map(d => d.id), plugin.styles))
  combineLatest({
    panels: context.visibleComputedSortedData$, boxes: context.seriesContainerPosition$,
    layout: context.layout$, size: context.size$,
    params: props.layerParams$, plugin: props.pluginParams$, locale: context.locale$, theme: context.theme$
  }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(state => {
    size = state.size
    params = state.params
    const now = d3.now()
    // 補間中的目前水位，作為新的起點
    const { t } = frameState(now)
    const currentLevels = new Map(balls.map(b => [b.key, interpolateLevel(b.fromLevel, b.toLevel, t)]))
    const percent = createNumberFormatter('percent', state.locale)
    balls = state.panels.flatMap((data, i) => {
      const box = state.boxes[i]
      if (!data.length || !box || box.width <= 0 || box.height <= 0) return []
      const datum = data[0]
      const outerRadius = Math.min(box.width, box.height) * OUTER_RATIO
      const radius = outerRadius * LIQUID_RATIO
      const ratio = calcLiquidRatio(data.map(d => d.value), state.params.targetValue)
      const key = `${i}/${datum.series}`
      return [{
        key, datum,
        cx: state.layout.left + box.centerX,
        cy: state.layout.top + box.centerY,
        outerRadius, radius, ratio,
        fromLevel: currentLevels.get(key) ?? 0,
        toLevel: Math.max(0, Math.min(1, ratio)),
        color: datum.color,
        labelColor: getDatumColor({ datum, colorType: 'primary', theme: state.theme as Theme }),
        labelInnerColor: getDatumColor({ datum, colorType: 'background', theme: state.theme as Theme }),
        label: percent(ratio),
        fontSize: radius * 0.4,
        members: data
      }]
    })
    levelStart = now
    levelDuration = state.plugin.styles.transitionDuration
    levelEase = getD3TransitionEase(state.plugin.styles.transitionEase)
    start()
  })

  return () => {
    motion.stop()
    destroy$.next()
    timer?.stop()
    events?.destroy()
    svg?.remove()
  }
}
