
"use client"

import { useMemo, useState } from "react"

import {
  Bar,
  BarChart,
  CartesianGrid,
  Customized,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

type Entry = {
  avv: string
  date: string
  quantity: number
  type: "received" | "pending"
}

type AvvData = {
  avv: string
  description: string
  entries: Entry[]
}

type Period = "week" | "month" | "year"

const LIMIT = 38

const COLORS: Record<string, string> = {
  "130205*": "#2563eb",
  "130307*": "#16a34a",
  "130310*": "#d97706",
}

const AVV_CODES = [
  "130205*",
  "130307*",
  "130310*",
]

const SERIES = AVV_CODES.map((avv) => ({
  avv,
  actualKey: `actual_${avv}`,
  pendingKey: `pending_${avv}`,
}))

function dateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")

  return `${year}-${month}-${day}`
}

function getBucketDate(date: Date, period: Period) {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)

  if (period === "week") {
    const weekday = (result.getDay() + 6) % 7
    result.setDate(result.getDate() - weekday)
  }

  if (period === "month") {
    result.setDate(1)
  }

  if (period === "year") {
    result.setMonth(0, 1)
  }

  return result
}

function nextBucket(date: Date, period: Period) {
  const result = new Date(date)

  if (period === "week") {
    result.setDate(result.getDate() + 7)
  }

  if (period === "month") {
    result.setMonth(result.getMonth() + 1)
  }

  if (period === "year") {
    result.setFullYear(result.getFullYear() + 1)
  }

  return result
}

function getWeekNumber(date: Date) {
  const temp = new Date(date)
  temp.setHours(0, 0, 0, 0)
  temp.setDate(temp.getDate() + 3 - ((temp.getDay() + 6) % 7))

  const firstThursday = new Date(temp.getFullYear(), 0, 4)
  firstThursday.setDate(
    firstThursday.getDate() +
      3 -
      ((firstThursday.getDay() + 6) % 7)
  )

  return (
    1 +
    Math.round(
      (temp.getTime() - firstThursday.getTime()) /
        604800000
    )
  )
}

function formatLabel(date: Date, period: Period) {
  if (period === "week") {
    return `KW ${String(getWeekNumber(date)).padStart(2, "0")} ${date.getFullYear()}`
  }

  if (period === "month") {
    return date.toLocaleDateString("de-DE", {
      month: "short",
      year: "numeric",
    })
  }

  return String(date.getFullYear())
}

function ChartPatterns() {
  return (
    <defs>
      {AVV_CODES.map((avv) => (
        <pattern
          key={avv}
          id={`hatch-${avv.replace("*", "")}`}
          patternUnits="userSpaceOnUse"
          width="8"
          height="8"
        >
          <rect
            width="8"
            height="8"
            fill={COLORS[avv]}
          />

          <path
            d="M-2 2 L2 -2 M0 8 L8 0 M6 10 L10 6"
            stroke="white"
            strokeWidth="1.5"
            opacity="0.9"
          />
        </pattern>
      ))}
    </defs>
  )
}

export function AvvDashboardChart({
  avvData,
}: {
  avvData: AvvData[]
}) {
  const [period, setPeriod] = useState<Period>("week")

  const chartData = useMemo(() => {
    const entries = avvData.flatMap((item) => item.entries)

    if (entries.length === 0) {
      return []
    }

    const dates = entries.map((entry) =>
      getBucketDate(new Date(entry.date), period)
    )

    const minDate = new Date(
      Math.min(...dates.map((date) => date.getTime()))
    )

    const maxDate = new Date(
      Math.max(...dates.map((date) => date.getTime()))
    )

    const grouped = new Map<string, Record<string, number>>()

    entries.forEach((entry) => {
      const bucket = dateKey(
        getBucketDate(new Date(entry.date), period)
      )

      if (!grouped.has(bucket)) {
        grouped.set(bucket, {})
      }

      const values = grouped.get(bucket)!

      const key =
        entry.type === "received"
          ? `actual_${entry.avv}`
          : `pending_${entry.avv}`

      values[key] = (values[key] ?? 0) + entry.quantity
    })

    const result = []

    let current = minDate

    while (current <= maxDate) {
      const key = dateKey(current)
      const values = grouped.get(key) ?? {}

      const row: Record<string, string | number> = {
        date: key,
        label: formatLabel(current, period),
      }

      SERIES.forEach((series) => {
        row[series.actualKey] =
          values[series.actualKey] ?? 0

        row[series.pendingKey] =
          values[series.pendingKey] ?? 0
      })

      result.push(row)

      current = nextBucket(current, period)
    }

    return result
  }, [avvData, period])

  const maxQuantity = Math.max(
    LIMIT,
    ...chartData.map((row) =>
      SERIES.reduce(
        (sum, series) =>
          sum +
          Number(row[series.actualKey] ?? 0) +
          Number(row[series.pendingKey] ?? 0),
        0
      )
    )
  )

  const yMax = Math.max(
    45,
    Math.ceil(maxQuantity / 5) * 5
  )

  const formatTons = (value: number) =>
    `${value.toLocaleString("de-DE", {
      maximumFractionDigits: 1,
    })} t`

  return (
    <div className="w-full min-w-0 rounded-xl border bg-card p-6 space-y-6">

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

        <div>
          <h2 className="text-xl font-semibold">
            AVV 13 – Mengenübersicht
          </h2>

          <p className="text-sm text-muted-foreground mt-1">
            Angebotsmengen und tatsächliche Wareneingänge
          </p>
        </div>

        <div className="flex rounded-lg border p-1 gap-1">

          {(
            [
              ["week", "Wochen"],
              ["month", "Monate"],
              ["year", "Jahre"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setPeriod(value)}
              className={`rounded-md px-3 py-2 text-sm transition ${
                period === value
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              }`}
            >
              {label}
            </button>
          ))}

        </div>

      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-3">

        {avvData.map((item) => (
          <div
            key={item.avv}
            className="flex items-center gap-2 text-sm"
          >
            <div
              className="h-3 w-3 rounded-sm"
              style={{
                backgroundColor: COLORS[item.avv],
              }}
            />

            <div>
              <span className="font-medium">
                {item.avv}
              </span>

              <span className="text-muted-foreground ml-1">
                {item.description}
              </span>
            </div>
          </div>
        ))}

      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">

        <div className="flex items-center gap-2">
          <div className="h-4 w-4 border border-slate-400 bg-slate-400" />
          <span>Wiegeschein – tatsächlicher Eingang</span>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="h-4 w-4 border border-slate-400"
            style={{
              background:
                "repeating-linear-gradient(135deg, #94a3b8 0px, #94a3b8 2px, transparent 2px, transparent 5px)",
            }}
          />
          <span>Angebot – noch ausstehende Menge</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="h-0.5 w-6 bg-red-500" />
          <span>Maximalgrenze: 38 t</span>
        </div>

      </div>

      {chartData.length === 0 ? (
        <div className="flex h-[350px] items-center justify-center text-muted-foreground">
          Noch keine bezuschlagten AVV-13-Mengen vorhanden.
        </div>
      ) : (
        <div className="w-full min-w-0">

          <div
            className="w-full min-w-0"
            style={{ height: 420 }}
          >

            <ResponsiveContainer width="100%" height="100%">
                
              <BarChart
                data={chartData}
                margin={{
                  top: 20,
                  right: 25,
                  left: 10,
                  bottom: 20,
                }}
                barCategoryGap="25%"
              >

                <Customized component={ChartPatterns} />

                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12 }}
                  interval="preserveStartEnd"
                  minTickGap={15}
                />

                <YAxis
                  domain={[0, yMax]}
                  tickFormatter={(value) => `${value} t`}
                  tick={{ fontSize: 12 }}
                  label={{
                    value: "Menge in Tonnen",
                    angle: -90,
                    position: "insideLeft",
                    offset: 0,
                  }}
                />

                <Tooltip
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.label ?? ""
                  }
                  formatter={(value, name) => [
                    formatTons(Number(value)),
                    String(name),
                  ]}
                />

                {SERIES.map((series) => (
                  <Bar
                    key={series.avv}
                    dataKey={series.actualKey}
                    name={`${series.avv} – Wareneingang`}
                    stackId="gesamt"
                    fill={COLORS[series.avv]}
                    isAnimationActive={false}
                  />
                ))}

                {SERIES.map((series) => (
                  <Bar
                    key={`pending-${series.avv}`}
                    dataKey={series.pendingKey}
                    name={`${series.avv} – Angebot`}
                    stackId="gesamt"
                    fill={`url(#hatch-${series.avv.replace("*", "")})`}
                    isAnimationActive={false}
                  />
                ))}
                <ReferenceArea
                    y1={LIMIT}
                    y2={yMax}
                    fill="#94a3b8"
                    fillOpacity={0.5}
                    stroke="none"
                    />
                <ReferenceLine
                  y={LIMIT}
                  stroke="#dc2626"
                  strokeWidth={2}
                  strokeDasharray="6 3"
                  label={{
                    value: "38 t",
                    position: "insideTopRight",
                    fill: "#dc2626",
                    fontSize: 12,
                  }}
                />

              </BarChart>

            </ResponsiveContainer>

          </div>

        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Die schraffierte Menge entspricht dem noch offenen
        Anteil der bezuschlagten Angebotsmenge. Tatsächliche
        Wareneingänge werden vollständig berücksichtigt,
        auch bei Überlieferung. Die 38-t-Grenze bezieht
        sich auf die Summe aller drei AVV.
      </p>

    </div>
  )
}
