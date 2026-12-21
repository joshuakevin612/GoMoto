import { useId } from 'react'
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { fmtMoney, fmtMoneyShort, fmtMonth, fmtNum, LOCALE } from './format'
import { reducedMotion, useSeen } from './motion'
import { useViz } from './theme'


function TooltipBox({ title, rows }: { title: string; rows: { color?: string; label: string; value: string }[] }) {
  return (
    <div className="min-w-44 rounded-lg border border-line bg-paper px-3 py-2.5 text-[13px] shadow-[0_4px_16px_rgba(0,0,0,0.08)]">
      <div className="mb-1.5 font-medium text-fg">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-fg-muted">
            {r.color && <span className="h-0.5 w-3" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="tabular-nums font-medium text-fg">{r.value}</span>
        </div>
      ))}
    </div>
  )
}

export interface MonthPoint {
  date: Date
  premium: number
  claimsPaid: number
}

/** Premium written vs claims paid per month: two series in the same unit, one axis. */
export function PremiumClaimsChart({ data }: { data: MonthPoint[] }) {
  const rows = data.map((d) => ({ ...d, month: fmtMonth(d.date) }))
  const VIZ = useViz()
  const axisTick = { fill: VIZ.inkMuted, fontSize: 12 }
  const [box, seen] = useSeen<HTMLDivElement>()
  const id = useId().replace(/:/g, '')
  const still = reducedMotion()
  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-4 flex gap-5 text-[13px] text-fg-muted" role="list" aria-label="Legend">
        <span role="listitem" className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full" style={{ background: VIZ.premium }} /> Premium written
        </span>
        <span role="listitem" className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full" style={{ background: VIZ.claims }} /> Claims paid
        </span>
      </div>
      <div ref={box} className="min-h-80 flex-1">
        {seen && (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 4 }}>
            <defs>
              {/* Each line casts a faint glow onto the floor below it, like the stage lights. */}
              <linearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={VIZ.premium} stopOpacity={0.22} />
                <stop offset="1" stopColor={VIZ.premium} stopOpacity={0} />
              </linearGradient>
              <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={VIZ.claims} stopOpacity={0.18} />
                <stop offset="1" stopColor={VIZ.claims} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={VIZ.grid} vertical={false} />
            <XAxis dataKey="month" tick={axisTick} tickLine={false} axisLine={{ stroke: VIZ.axis }} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={fmtMoneyShort} width={56} />
            <Tooltip
              cursor={{ stroke: VIZ.inkMuted, strokeDasharray: '3 4' }}
              animationDuration={160}
              content={(p: TooltipContentProps<ValueType, NameType>) =>
                p.active && p.payload?.length ? (
                  <TooltipBox
                    title={(p.payload[0].payload as MonthPoint).date.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' })}
                    rows={[
                      { color: VIZ.premium, label: 'Premium written', value: fmtMoney(p.payload[0].payload.premium) },
                      { color: VIZ.claims, label: 'Claims paid', value: fmtMoney(p.payload[0].payload.claimsPaid) },
                    ]}
                  />
                ) : null
              }
            />
            {/* Drawn left to right as it scrolls in; claims follow premium a beat later. */}
            <Area
              type="monotone"
              dataKey="premium"
              name="Premium written"
              stroke={VIZ.premium}
              strokeWidth={2.2}
              fill={`url(#${id}p)`}
              dot={false}
              activeDot={{ r: 5, stroke: VIZ.surface, strokeWidth: 2, fill: VIZ.premium }}
              isAnimationActive={!still} animationDuration={1400} animationEasing="ease-in-out"
            />
            <Area
              type="monotone"
              dataKey="claimsPaid"
              name="Claims paid"
              stroke={VIZ.claims}
              strokeWidth={2.2}
              fill={`url(#${id}c)`}
              dot={false}
              activeDot={{ r: 5, stroke: VIZ.surface, strokeWidth: 2, fill: VIZ.claims }}
              isAnimationActive={!still} animationBegin={300} animationDuration={1400} animationEasing="ease-in-out"
            />
          </ComposedChart>
        </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}

/** Horizontal single-hue bars for counts by category, value labelled at the bar end. */
/** `tone` colours each bar by its value: only for figures that are a risk (the loss ratio), never decoration. */
export function CountBars({ data, unit, format = fmtNum, labelWidth = 116, tone }: { data: { label: string; value: number }[]; unit: string; format?: (n: number) => string; labelWidth?: number; tone?: (v: number) => string }) {
  const VIZ = useViz()
  const axisTick = { fill: VIZ.inkMuted, fontSize: 12 }
  const [box, seen] = useSeen<HTMLDivElement>()
  return (
    <div ref={box} style={{ height: data.length * 40 }}>
      {seen && (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }} barCategoryGap={10}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ ...axisTick, fill: VIZ.inkMuted }}
            tickLine={false}
            axisLine={false}
            width={labelWidth}
          />
          <Tooltip
            cursor={{ fill: VIZ.grid, fillOpacity: 0.6 }}
            animationDuration={160}
            content={(p: TooltipContentProps<ValueType, NameType>) =>
              p.active && p.payload?.length ? (
                <TooltipBox
                  title={String(p.payload[0].payload.label)}
                  rows={[{ label: unit, value: format(p.payload[0].payload.value) }]}
                />
              ) : null
            }
          />
          {/* Bars grow from the axis as they scroll in; the one under the pointer takes the lamp colour. */}
          <Bar dataKey="value" fill={VIZ.bar} activeBar={{ fill: VIZ.premium }} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={!reducedMotion()} animationDuration={1000} animationEasing="ease-out">
            {tone && data.map((d) => <Cell key={d.label} fill={tone(d.value)} />)}
            <LabelList dataKey="value" position="right" fill={VIZ.ink} fontSize={12} fontWeight={500} formatter={(v) => format(Number(v))} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      )}
    </div>
  )
}
