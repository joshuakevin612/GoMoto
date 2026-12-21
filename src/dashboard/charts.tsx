import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { fmtMoney, fmtMoneyShort, fmtMonth, fmtNum, LOCALE } from './format'
import { VIZ } from './ui'

const axisTick = { fill: VIZ.inkMuted, fontSize: 12 }

function TooltipBox({ title, rows }: { title: string; rows: { color?: string; label: string; value: string }[] }) {
  return (
    <div className="min-w-44 rounded-lg border border-line bg-white px-3 py-2.5 text-[13px] shadow-[0_4px_16px_rgba(0,0,0,0.08)]">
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
      <div className="min-h-80 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 4 }}>
            <CartesianGrid stroke={VIZ.grid} vertical={false} />
            <XAxis dataKey="month" tick={axisTick} tickLine={false} axisLine={{ stroke: VIZ.axis }} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={fmtMoneyShort} width={56} />
            <Tooltip
              cursor={{ stroke: VIZ.axis }}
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
            <Line
              type="linear"
              dataKey="premium"
              name="Premium written"
              stroke={VIZ.premium}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, stroke: VIZ.surface, strokeWidth: 2 }}
              isAnimationActive animationDuration={800} animationEasing="ease-out"
            />
            <Line
              type="linear"
              dataKey="claimsPaid"
              name="Claims paid"
              stroke={VIZ.claims}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, stroke: VIZ.surface, strokeWidth: 2 }}
              isAnimationActive animationDuration={800} animationEasing="ease-out"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

/** Horizontal single-hue bars for counts by category, value labelled at the bar end. */
export function CountBars({ data, unit, format = fmtNum, labelWidth = 116 }: { data: { label: string; value: number }[]; unit: string; format?: (n: number) => string; labelWidth?: number }) {
  return (
    <div style={{ height: data.length * 40 }}>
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
            cursor={{ fill: 'rgba(0,0,0,0.03)' }}
            content={(p: TooltipContentProps<ValueType, NameType>) =>
              p.active && p.payload?.length ? (
                <TooltipBox
                  title={String(p.payload[0].payload.label)}
                  rows={[{ label: unit, value: format(p.payload[0].payload.value) }]}
                />
              ) : null
            }
          />
          <Bar dataKey="value" fill={VIZ.bar} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive animationDuration={800} animationEasing="ease-out">
            <LabelList dataKey="value" position="right" fill={VIZ.ink} fontSize={12} fontWeight={500} formatter={(v) => format(Number(v))} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
