import { prisma } from "@/lib/prisma"

const AVV_CODES = [
  "130205*",
  "130307*",
  "130310*",
]

export async function getAvvDashboardData() {
  const [avvMasters, positions] = await Promise.all([
    prisma.avvMaster.findMany({
      where: {
        avv: {
          in: AVV_CODES,
        },
      },
      orderBy: {
        avv: "asc",
      },
    }),

    prisma.auctionPosition.findMany({
      where: {
        avv: {
          in: AVV_CODES,
        },
        calculation: {
          awarded: true,
        },
      },
      include: {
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
        },
      },
    }),
  ])

  const result = AVV_CODES.map((avv) => {
    const avvPositions = positions.filter(
      (position) => position.avv === avv
    )

    const entries = avvPositions.flatMap((position) => {
      const receivedTotal =
        position.incomingGoodsReceipts.reduce(
          (sum, receipt) => sum + receipt.quantity,
          0
        )

        const awardDate: Date =
        position.calculation.awardedAt ??
        position.calculation.updatedAt ??
        position.calculation.createdAt

      const outstanding = Math.max(
        position.quantity - receivedTotal,
        0
      )

        const data: {
        avv: string
        date: string
        quantity: number
        type: "received" | "pending"
        }[] = [
        ...position.incomingGoodsReceipts.map((receipt) => ({
            avv,
            date: receipt.receivedAt.toISOString(),
            quantity: receipt.quantity,
            type: "received" as const,
        })),
        ]

      if (outstanding > 0) {
        data.push({
          avv,
          date: awardDate.toISOString(),
          quantity: outstanding,
          type: "pending" as const,
        })
      }

      return data
    })

    return {
      avv,
      description:
        avvMasters.find((master) => master.avv === avv)
          ?.description ?? avv,
      entries,
    }
  })

  return result
}