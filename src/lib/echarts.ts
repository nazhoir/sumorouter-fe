// Only the ECharts pieces Kumo's TimeseriesChart needs, to keep the bundle small.
import { BarChart, LineChart } from 'echarts/charts'
import {
  AxisPointerComponent,
  BrushComponent,
  GridComponent,
  MarkLineComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([
  BarChart,
  LineChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  AxisPointerComponent,
  BrushComponent,
  ToolboxComponent,
  CanvasRenderer,
])

/**
 * KaliRouter chart colours, indexed like Kumo's own palette so
 * `ChartPalette.categorical(i, isDark)` can be swapped for `chartColor(i, isDark)`.
 * River teal, turmeric, water, brick, moss, and a deep teal for a sixth series.
 */
const LIGHT = ['#0e5b66', '#e39b2e', '#6fc2c6', '#c2502c', '#5c7c3a', '#8a6d3b']
const DARK = ['#6cc0c5', '#e39b2e', '#9fdcdf', '#e57a55', '#9cbf6b', '#d8b26a']

export const chartColor = (i: number, isDark: boolean) => (isDark ? DARK : LIGHT)[i % (isDark ? DARK.length : LIGHT.length)]

export { echarts }
