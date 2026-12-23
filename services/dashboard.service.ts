import { prisma } from "@/lib/prisma"

const GROUP_PREFIXES = ["13", "15", "16", "17", "19", "20"] as const

type AvvPrefix = (typeof GROUP_PREFIXES)[number]

type DailyPoint = {
  date: string
  actual: number
  pending: number
}

export type AvvDashboardItem = {
  group: AvvPrefix
  avv: string
  description: string
  daily: DailyPoint[]
}

function toDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)

  const year = parts.find((part) => part.type === "year")?.value
  const month = parts.find((part) => part.type === "month")?.value
  const day = parts.find((part) => part.type === "day")?.value

  return `${year}-${month}-${day}`
}

function addOneDay(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)

  return date.toISOString().slice(0, 10)
}

function normalizeAvv(avv: string) {
  return avv.trim().replace(/\*+$/, "")
}

export async function getAvvDashboardData(): Promise<AvvDashboardItem[]> {
  const [avvMasters, positions] = await Promise.all([
    prisma.avvMaster.findMany({
      orderBy: {
        avv: "asc",
      },
      select: {
        avv: true,
        description: true,
      },
    }),

    prisma.auctionPosition.findMany({
      where: {
        calculation: {
          awarded: true,
        },
        OR: GROUP_PREFIXES.map((prefix) => ({
          avv: {
            startsWith: prefix,
          },
        })),
      },
      select: {
        avv: true,
        description: true,
        quantity: true,
        calculation: {
          select: {
            awardedAt: true,
            updatedAt: true,
            createdAt: true,
          },
        },
        incomingGoodsReceipts: {
          select: {
            receivedAt: true,
            quantity: true,
          },
          orderBy: {
            receivedAt: "asc",
          },
        },
      },
    }),
  ])

  const result: AvvDashboardItem[] = []

  for (const prefix of GROUP_PREFIXES) {
    const groupMasters = avvMasters.filter((item) =>
      normalizeAvv(item.avv).startsWith(prefix)
    )

    const groupPositions = positions.filter((item) =>
      normalizeAvv(item.avv).startsWith(prefix)
    )

    const codes = Array.from(
      new Set([
        ...groupMasters.map((item) => normalizeAvv(item.avv)),
        ...groupPositions.map((item) => normalizeAvv(item.avv)),
      ])
    ).sort()

    const preparedPositions = groupPositions.map((position) => {
      const awardDate =
        position.calculation.awardedAt ??
        position.calculation.updatedAt ??
        position.calculation.createdAt

      return {
        avvKey: normalizeAvv(position.avv),
        quantity: position.quantity,
        awardDateKey: toDateKey(awardDate),
        receipts: position.incomingGoodsReceipts.map((receipt) => ({
          dateKey: toDateKey(receipt.receivedAt),
          quantity: receipt.quantity,
        })),
      }
    })

    const allDates = preparedPositions.flatMap((position) => [
      position.awardDateKey,
      ...position.receipts.map((receipt) => receipt.dateKey),
    ])

    const todayKey = toDateKey(new Date())

    const firstDate =
      allDates.length > 0
        ? [...allDates].sort()[0]
        : todayKey

    for (const code of codes) {
      const avvPositions = preparedPositions.filter(
        (position) => position.avvKey === code
      )

      const master = groupMasters.find(
        (item) => normalizeAvv(item.avv) === code
      )

      const originalPosition = groupPositions.find(
        (item) => normalizeAvv(item.avv) === code
      )

      const daily: DailyPoint[] = []

      if (avvPositions.length > 0 && firstDate <= todayKey) {
        let currentDate = firstDate

        while (currentDate <= todayKey) {
          let actual = 0
          let pending = 0

          for (const position of avvPositions) {
            const receivedTotal = position.receipts.reduce(
              (sum, receipt) =>
                receipt.dateKey <= currentDate
                  ? sum + receipt.quantity
                  : sum,
              0
            )

            // Tatsächlicher Bestand:
            // Alle bis einschließlich heute eingegangenen Mengen.
            actual += receivedTotal

            // Geplanter Bestand:
            // Ab Zuschlagsdatum gilt die noch nicht angelieferte Menge.
            if (position.awardDateKey <= currentDate) {
              pending += Math.max(
                position.quantity - receivedTotal,
                0
              )
            }
          }

          daily.push({
            date: currentDate,
            actual,
            pending,
          })

          currentDate = addOneDay(currentDate)
        }
      }

      result.push({
        group: prefix,
        avv: originalPosition?.avv ?? master?.avv ?? code,
        description:
          master?.description ??
          originalPosition?.description ??
          code,
        daily,
      })
    }
  }

  return result
}