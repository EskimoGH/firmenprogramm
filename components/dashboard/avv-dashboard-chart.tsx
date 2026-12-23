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

type Period = "day" | "week" | "month" | "year"
type AvvPrefix = "13" | "15" | "16" | "17" | "19" | "20"

type DailyPoint = {
  date: string
  actual: number
  pending: number
}

type AvvData = {
  group: AvvPrefix
  avv: string
  description: string
  daily: DailyPoint[]
}

type ChartSeries = {
  avv: string
  actualKey: string
  pendingKey: string
  color: string
  patternId: string
}

const GROUPS: {
  prefix: AvvPrefix
  title: string
  limit: number
}[] = [
  {
    prefix: "13",
    title: "AVV-Gruppe 13 – Mengenübersicht",
    limit: 38,
  },
  {
    prefix: "15",
    title: "AVV-Gruppe 15 – Mengenübersicht",
    limit: 10,
  },
  {
    prefix: "16",
    title: "AVV-Gruppe 16 – Mengenübersicht",
    limit: 173,
  },
  {
    prefix: "17",
    title: "AVV-Gruppe 17 – Mengenübersicht",
    limit: 318,
  },
  {
    prefix: "19",
    title: "AVV-Gruppe 19 – Mengenübersicht",
    limit: 75,
  },
  {
    prefix: "20",
    title: "AVV-Gruppe 20 – Mengenübersicht",
    limit: 1,
  },
]

const COLORS: Record<string, string> = {
  "130205": "#2563eb",
  "130307": "#16a34a",
  "130310": "#d97706",
  "170204": "#7c3aed",
}

const FALLBACK_COLORS = [
  "#0891b2",
  "#db2777",
  "#65a30d",
  "#ea580c",
  "#475569",
  "#9333ea",
  "#0d9488",
  "#be123c",
]

function normalizeAvv(avv: string) {
  return avv.trim().replace(/\*+$/, "")
}

function safeKey(avv: string) {
  return normalizeAvv(avv).replace(/[^a-zA-Z0-9]/g, "_")
}

function getColor(avv: string, index: number) {
  return (
    COLORS[normalizeAvv(avv)] ??
    FALLBACK_COLORS[index % FALLBACK_COLORS.length]
  )
}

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
  if (period === "day") {
    return date.toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "2-digit",
    })
  }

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

function formatTons(value: number) {
  return `${value.toLocaleString("de-DE", {
    maximumFractionDigits: 1,
  })} t`
}

function ChartPatterns({
  series,
}: {
  series: ChartSeries[]
}) {
  return (
    <defs>
      {series.map((item) => (
        <pattern
          key={item.patternId}
          id={item.patternId}
          patternUnits="userSpaceOnUse"
          width="8"
          height="8"
        >
          <rect
            width="8"
            height="8"
            fill={item.color}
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

function AvvChartPanel({
  group,
  avvData,
  period,
  onPeriodChange,
  showPeriodControls,
}: {
  group: (typeof GROUPS)[number]
  avvData: AvvData[]
  period: Period
  onPeriodChange: (period: Period) => void
  showPeriodControls: boolean
}) {
  const series = useMemo<ChartSeries[]>(
    () =>
      avvData.map((item, index) => {
        const key = safeKey(item.avv)

        return {
          avv: item.avv,
          actualKey: `actual_${key}`,
          pendingKey: `pending_${key}`,
          color: getColor(item.avv, index),
          patternId: `hatch-${group.prefix}-${key}`,
        }
      }),
    [avvData, group.prefix]
  )

  const chartData = useMemo(() => {
    const allDates = Array.from(
      new Set(
        avvData.flatMap((item) =>
          item.daily.map((point) => point.date)
        )
      )
    ).sort()

    if (allDates.length === 0) {
      return []
    }

    const dailyRows = allDates.map((date) => {
      const row: Record<string, string | number> = {
        date,
      }

      avvData.forEach((item) => {
        const point = item.daily.find(
          (entry) => entry.date === date
        )

        const key = safeKey(item.avv)

        row[`actual_${key}`] = point?.actual ?? 0
        row[`pending_${key}`] = point?.pending ?? 0
      })

      return row
    })

    if (period === "day") {
      return dailyRows.map((row) => {
        const date = new Date(`${row.date}T12:00:00`)

        return {
          ...row,
          label: formatLabel(date, period),
        }
      })
    }

    // Für Wochen, Monate und Jahre wird der letzte
    // Tagesbestand des jeweiligen Zeitraums verwendet.
    const grouped = new Map<
      string,
      Record<string, string | number>
    >()

    dailyRows.forEach((row) => {
      const date = new Date(`${row.date}T12:00:00`)
      const bucketDate = getBucketDate(date, period)
      const bucketKey = dateKey(bucketDate)

      grouped.set(bucketKey, {
        ...row,
        date: bucketKey,
        label: formatLabel(bucketDate, period),
      })
    })

    return Array.from(grouped.values())
  }, [avvData, period])

const maxQuantity = Math.max(
  group.limit,
  ...chartData.map((row) => {
    const values = row as Record<string, string | number>;

    return series.reduce(
      (sum, item) =>
        sum +
        Number(values[item.actualKey] ?? 0) +
        Number(values[item.pendingKey] ?? 0),
      0
    );
  })
);

  const yMax = Math.max(
    Math.ceil((group.limit * 1.15) / 5) * 5,
    Math.ceil(maxQuantity / 5) * 5
  )

  return (
    <div className="w-full min-w-0 space-y-6 rounded-xl border bg-card p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">
            {group.title}
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Tatsächlicher Bestand und geplante Zuschlagsmengen
          </p>
        </div>

        {showPeriodControls && (
          <div className="flex flex-wrap gap-1 rounded-lg border p-1">
            {(
              [
                ["day", "Tage"],
                ["week", "Wochen"],
                ["month", "Monate"],
                ["year", "Jahre"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => onPeriodChange(value)}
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
        )}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {avvData.map((item, index) => (
          <div
            key={item.avv}
            className="flex items-center gap-2 text-sm"
          >
            <div
              className="h-3 w-3 rounded-sm"
              style={{
                backgroundColor: getColor(item.avv, index),
              }}
            />

            <div>
              <span className="font-medium">
                {item.avv}
              </span>

              <span className="ml-1 text-muted-foreground">
                {item.description}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 border border-slate-400 bg-slate-400" />
          <span>Tatsächlicher Bestand</span>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="h-4 w-4 border border-slate-400"
            style={{
              background:
                "repeating-linear-gradient(135deg, #94a3b8 0px, #94a3b8 2px, transparent 2px, transparent 5px)",
            }}
          />
          <span>Geplant – noch nicht angeliefert</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="h-0.5 w-6 bg-red-500" />
          <span>Maximalgrenze: {group.limit} t</span>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="flex h-[350px] items-center justify-center text-muted-foreground">
          Noch keine bezuschlagten AVV-{group.prefix}-Mengen vorhanden.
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
                <Customized
                  component={
                    <ChartPatterns series={series} />
                  }
                />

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

                {series.map((item) => (
                  <Bar
                    key={item.avv}
                    dataKey={item.actualKey}
                    name={`${item.avv} – Bestand`}
                    stackId="gesamt"
                    fill={item.color}
                    isAnimationActive={false}
                  />
                ))}

                {series.map((item) => (
                  <Bar
                    key={`pending-${item.avv}`}
                    dataKey={item.pendingKey}
                    name={`${item.avv} – geplant`}
                    stackId="gesamt"
                    fill={`url(#${item.patternId})`}
                    isAnimationActive={false}
                  />
                ))}

                <ReferenceArea
                  y1={group.limit}
                  y2={yMax}
                  fill="#94a3b8"
                  fillOpacity={0.5}
                  stroke="none"
                />

                <ReferenceLine
                  y={group.limit}
                  stroke="#dc2626"
                  strokeWidth={2}
                  strokeDasharray="6 3"
                  label={{
                    value: `${group.limit} t`,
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
        Jeder Balken zeigt den Bestand zum Ende des Tages
        beziehungsweise des gewählten Zeitraums. Die
        schraffierte Menge entspricht den noch nicht
        angelieferten Restmengen aus Zuschlägen. Bei
        Wareneingang wird die Menge vom geplanten in den
        tatsächlichen Bestand übertragen. Die Maximalgrenze
        gilt für die Summe aller AVV-Codes dieser Gruppe.
      </p>
    </div>
  )
}

export function AvvDashboardChart({
  avvData,
}: {
  avvData: AvvData[]
}) {
  const [period, setPeriod] = useState<Period>("week")

  return (
    <div className="space-y-8">
      {GROUPS.map((group, index) => (
        <AvvChartPanel
          key={group.prefix}
          group={group}
          avvData={avvData.filter(
            (item) => item.group === group.prefix
          )}
          period={period}
          onPeriodChange={setPeriod}
          showPeriodControls={index === 0}
        />
      ))}
    </div>
  )
}