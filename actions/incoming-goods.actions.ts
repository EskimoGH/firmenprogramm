"use server"

import { prisma } from "@/lib/prisma"
import { DocumentType, ProjectStatus } from "@prisma/client"
import { mkdir, writeFile, unlink } from "fs/promises"
import path from "path"
import { revalidatePath } from "next/cache"

async function removeStoredDocument(document: { path: string } | null) {
  if (!document) return
  try {
    await unlink(path.join(process.cwd(), "storage", document.path))
  } catch {
    // Die Datenbankänderung soll nicht an einer fehlenden Datei scheitern.
  }
}

async function storeWeighSlip(file: File, projectId: string) {
  if (!file || file.size === 0) return null
  const allowed = ["application/pdf", "image/jpeg", "image/png"]
  if (!allowed.includes(file.type)) {
    throw new Error("Bitte nur PDF-, JPG- oder PNG-Dateien hochladen.")
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Der Wiegeschein darf maximal 15 MB groß sein.")
  }

  const folder = path.join(process.cwd(), "storage", "projects", projectId)
  await mkdir(folder, { recursive: true })
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_")
  const filename = `${Date.now()}-${safeName}`
  const relativePath = `projects/${projectId}/${filename}`
  await writeFile(path.join(folder, filename), Buffer.from(await file.arrayBuffer()))

  return prisma.projectDocument.create({
    data: {
      originalName: file.name,
      filename,
      mimeType: file.type,
      size: file.size,
      type: DocumentType.DELIVERY_NOTE,
      path: relativePath,
      projectId,
    },
  })
}

async function getAwardedPosition(auctionPositionId: string) {
  const position = await prisma.auctionPosition.findUnique({
    where: { id: auctionPositionId },
    include: { calculation: { include: { project: true } } },
  })

  if (!position || !position.calculation.awarded || position.calculation.project.status !== ProjectStatus.ZUSCHLAG) {
    throw new Error("Wareneingänge können nur für bezuschlagte Positionen erfasst werden.")
  }

  return { position, projectId: position.calculation.projectId }
}

export async function saveIncomingGoodsReceipt(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim()
  const auctionPositionId = String(formData.get("auctionPositionId") ?? "").trim()
  const dateValue = String(formData.get("receivedAt") ?? "").trim()
  const quantity = Number(String(formData.get("quantity") ?? "").replace(",", "."))
  const metalShareRaw = String(formData.get("metalShare") ?? "").trim()
  const metalShare = metalShareRaw === "" ? null : Number(metalShareRaw.replace(",", "."))
  const weighSlipNumber = String(formData.get("weighSlipNumber") ?? "").trim()
  const note = String(formData.get("note") ?? "").trim()
  const file = formData.get("file")

  if (!auctionPositionId || !dateValue || !Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("Bitte Wiegedatum und eine gültige Menge größer 0 eingeben.")
  }
  if (metalShare !== null && (!Number.isFinite(metalShare) || metalShare < 0 || metalShare > 100)) {
    throw new Error("Der Buntmetallanteil muss zwischen 0 und 100 % liegen.")
  }

  const { position, projectId } = await getAwardedPosition(auctionPositionId)
  const receivedAt = new Date(`${dateValue}T12:00:00`)
  if (Number.isNaN(receivedAt.getTime())) throw new Error("Ungültiges Wiegedatum.")

  let newDocument: Awaited<ReturnType<typeof storeWeighSlip>> = null
  try {
    if (file instanceof File && file.size > 0) {
      newDocument = await storeWeighSlip(file, projectId)
    }

    if (id) {
      const existing = await prisma.incomingGoodsReceipt.findUnique({
        where: { id },
        include: { document: true },
      })
      if (!existing || existing.auctionPositionId !== position.id) {
        throw new Error("Der Wareneingang wurde nicht gefunden.")
      }

      await prisma.incomingGoodsReceipt.update({
        where: { id },
        data: {
          receivedAt,
          quantity,
          metalShare,
          weighSlipNumber: weighSlipNumber || null,
          note: note || null,
          ...(newDocument ? { documentId: newDocument.id } : {}),
        },
      })

      if (newDocument && existing.document) {
        await prisma.projectDocument.delete({ where: { id: existing.document.id } })
        await removeStoredDocument(existing.document)
      }
    } else {
      await prisma.incomingGoodsReceipt.create({
        data: {
          auctionPositionId: position.id,
          receivedAt,
          quantity,
          metalShare,
          weighSlipNumber: weighSlipNumber || null,
          note: note || null,
          documentId: newDocument?.id ?? null,
        },
      })
    }
  } catch (error) {
    if (newDocument) {
      await prisma.projectDocument.delete({ where: { id: newDocument.id } }).catch(() => undefined)
      await removeStoredDocument(newDocument)
    }
    throw error
  }

  revalidatePath(`/projekte/${projectId}`)
  revalidatePath(`/projekte/${projectId}/dokumente`)
  revalidatePath("/")
}

export async function deleteIncomingGoodsReceipt(id: string) {
  const existing = await prisma.incomingGoodsReceipt.findUnique({
    where: { id },
    include: {
      document: true,
      auctionPosition: { include: { calculation: true } },
    },
  })
  if (!existing) throw new Error("Der Wareneingang wurde nicht gefunden.")

  const { projectId } = await getAwardedPosition(existing.auctionPositionId)
  await prisma.incomingGoodsReceipt.delete({ where: { id } })

  if (existing.document) {
    await prisma.projectDocument.delete({ where: { id: existing.document.id } })
    await removeStoredDocument(existing.document)
  }

  revalidatePath(`/projekte/${projectId}`)
  revalidatePath(`/projekte/${projectId}/dokumente`)
  revalidatePath("/")
}
