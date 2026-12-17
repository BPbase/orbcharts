import { CARTESIAN_AXIS_STYLE } from '../../const/axisDefaults'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import { DEFAULT_CATEGORY_AXIS_STYLE } from '../../const/sharedPluginParams'
import type { TimelinePlotPluginParams, TimelinePlotTimeAxisParams, TimelinePlotMilestoneParams,
  TimelinePlotReferenceLineParams, TimelinePlotTaskBarParams, TimelinePlotTimeBubbleParams } from './types'

export const DEFAULT_TIMELINE_PLOT_PARAMS: TimelinePlotPluginParams = {
  graphicRenderer: 'canvas', datasetIndex: 0, visibleFilter: () => true,
  styles: { padding: { left: 20, right: 20, top: 20, bottom: 20 },
    highlightTarget: 'datum', highlightDefault: null, unhighlightedOpacity: 0.3,
    ...DEFAULT_MOTION_DURATIONS, transitionEase: 'easeCubic' }
}
export const DEFAULT_TIMELINE_TASK_BAR_PARAMS: TimelinePlotTaskBarParams = { intervalDimensions: ['start', 'end'] }
export const DEFAULT_TIMELINE_MILESTONE_PARAMS: TimelinePlotMilestoneParams = { timeDimension: 'auto', labelVisible: true }
export const DEFAULT_TIMELINE_TIME_AXIS_PARAMS: TimelinePlotTimeAxisParams = {
  ...DEFAULT_CATEGORY_AXIS_STYLE, ...CARTESIAN_AXIS_STYLE, ticks: 'auto', tickFormat: 'auto', dateFormat: 'auto'
}
export const DEFAULT_TIMELINE_REFERENCE_LINE_PARAMS: TimelinePlotReferenceLineParams = { value: 'today', label: '' }
export const DEFAULT_TIMELINE_TIME_BUBBLE_PARAMS: TimelinePlotTimeBubbleParams = {
  bubbleDimensions: 'auto', radiusRange: [5, 14], collisionSpacing: 1.5
}
