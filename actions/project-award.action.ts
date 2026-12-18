"use server"

import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache"
import { ProjectStatus } from "@prisma/client"

export async function awardCalculation(
  projectId: string,
  calculationId: string
) {
  const awardedAt = new Date()

  await prisma.$transaction([
    prisma.calculation.update({
      where: {
        id: calculationId,
        projectId,
      },
      data: {
        awarded: true,
        awardedAt,
      },
    }),

    prisma.project.update({
      where: {
        id: projectId,
      },
      data: {
        status: ProjectStatus.ZUSCHLAG,
      },
    }),
  ])

  revalidatePath("/")
  revalidatePath(`/projekte/${projectId}`)
}