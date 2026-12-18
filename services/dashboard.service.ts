
import { prisma } from "@/lib/prisma"

type AvvPrefix = "13" | "15"

type DailyPoint = {
  date: string
  actual: number
  pending: number
}

type AvvDashboardItem = {
  group: AvvPrefix
  avv: string
  description: string
  daily: DailyPoint[]
}

function toDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date)
}

function addOneDay(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

function normalizeAvv(avv: string) {
  return avv.trim().replace(/\*+$/, "")
}

async function buildAvvGroup(
  prefix: AvvPrefix,
  avvMasters: { avv: string; description: string }[]
): Promise<AvvDashboardItem[]> {
  const positions = await prisma.auctionPosition.findMany({
    where: {
      avv: {
        startsWith: prefix,
      },
      calculation: {
        awarded: true,
      },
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
  })

  const groupMasters = avvMasters.filter((item) =>
    normalizeAvv(item.avv).startsWith(prefix)
  )

  const codes = Array.from(
    new Set([
      ...groupMasters.map((item) => normalizeAvv(item.avv)),
      ...positions.map((item) => normalizeAvv(item.avv)),
    ])
  ).sort()

  if (codes.length === 0) {
    return []
  }

  const preparedPositions = positions.map((position) => {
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
      ? allDates.sort()[0]
      : todayKey

  const result: AvvDashboardItem[] = []

  for (const code of codes) {
    const avvPositions = preparedPositions.filter(
      (position) => position.avvKey === code
    )

    const master = groupMasters.find(
      (item) => normalizeAvv(item.avv) === code
    )

    const originalPosition = positions.find(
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
          // Alle bis zu diesem Tag eingegangenen Mengen.
          actual += receivedTotal

          // Erwarteter Bestand:
          // Zuschlag gilt ab dem Zuschlagstag.
          // Bereits angelieferte Mengen werden abgezogen.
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
      avv:
        originalPosition?.avv ??
        master?.avv ??
        code,
      description:
        master?.description ??
        originalPosition?.description ??
        code,
      daily,
    })
  }

  return result
}

export async function getAvvDashboardData() {
  const avvMasters = await prisma.avvMaster.findMany({
    orderBy: {
      avv: "asc",
    },
    select: {
      avv: true,
      description: true,
    },
  })

  const [group13, group15] = await Promise.all([
    buildAvvGroup("13", avvMasters),
    buildAvvGroup("15", avvMasters),
  ])

  return [...group13, ...group15]
}
