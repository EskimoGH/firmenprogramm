"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Plus, Pencil, Trash2, FileText, Truck } from "lucide-react"
import { toast } from "sonner"
import { saveIncomingGoodsReceipt, deleteIncomingGoodsReceipt } from "@/actions/incoming-goods.actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader,
  DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { formatNumber } from "@/lib/format/number-to"

type Receipt = {
  id: string
  receivedAt: Date | string
  weighSlipNumber: string | null
  quantity: number
  metalShare: number | null
  note: string | null
  document: { id: string; originalName: string } | null
}

type Position = {
  id: string
  avv: string
  positionNo: number
  description: string
  quantity: number
  metalShare: number | null
  materialValue: number | null
  incomingGoodsReceipts: Receipt[]
}

function dateForInput(value?: Date | string | null) {
  if (!value) return new Date().toISOString().slice(0, 10)
  return new Date(value).toISOString().slice(0, 10)
}

function displayDate(value: Date | string) {
  return new Intl.DateTimeFormat("de-DE").format(new Date(value))
}

function formatEuro(value: number | null | undefined) {
  if (value == null) return "–"
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(value)
}

export function WareneingangCard({ positions }: { positions: Position[] }) {
  const router = useRouter()
  const [dialogPosition, setDialogPosition] = useState<Position | null>(null)
  const [editingReceipt, setEditingReceipt] = useState<Receipt | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const totals = useMemo(() => {
    return positions.reduce((acc, position) => {
      acc.target += position.quantity
      acc.received += position.incomingGoodsReceipts.reduce((sum, receipt) => sum + receipt.quantity, 0)
      return acc
    }, { target: 0, received: 0 })
  }, [positions])

  function openNew(position: Position) {
    setDialogPosition(position)
    setEditingReceipt(null)
    setDialogOpen(true)
  }

  function openEdit(position: Position, receipt: Receipt) {
    setDialogPosition(position)
    setEditingReceipt(receipt)
    setDialogOpen(true)
  }

  function closeDialog(open: boolean) {
    setDialogOpen(open)
    if (!open) {
      setDialogPosition(null)
      setEditingReceipt(null)
    }
  }

  function submit(formData: FormData) {
    if (!dialogPosition) return
    formData.set("auctionPositionId", dialogPosition.id)
    if (editingReceipt) formData.set("id", editingReceipt.id)
    startTransition(async () => {
      try {
        await saveIncomingGoodsReceipt(formData)
        toast.success(editingReceipt ? "Wareneingang aktualisiert." : "Wareneingang gespeichert.")
        closeDialog(false)
        router.refresh()
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Speichern fehlgeschlagen.")
      }
    })
  }

  function removeReceipt(receipt: Receipt) {
    if (!window.confirm("Diesen Wareneingang einschließlich des zugehörigen Wiegescheins löschen?")) return
    startTransition(async () => {
      try {
        await deleteIncomingGoodsReceipt(receipt.id)
        toast.success("Wareneingang gelöscht.")
        router.refresh()
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Löschen fehlgeschlagen.")
      }
    })
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Truck className="h-5 w-5" /> Wareneingang
          </CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Erfasste Lieferungen und Wiegescheine je Angebotsposition
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={closeDialog}>
          <DialogTrigger render={<Button type="button" onClick={() => positions[0] && openNew(positions[0])} disabled={positions.length === 0}><Plus className="mr-2 h-4 w-4" /> Eingang</Button>} />
          <ReceiptDialog
            position={dialogPosition}
            receipt={editingReceipt}
            pending={isPending}
            onSubmit={submit}
          />
        </Dialog>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-6 rounded-lg bg-muted/50 px-4 py-3 text-sm">
          <div><span className="text-muted-foreground">Gesamt Soll: </span><strong>{formatNumber(totals.target)} to</strong></div>
          <div><span className="text-muted-foreground">Gesamt Ist: </span><strong>{formatNumber(totals.received)} to</strong></div>
          <div><span className="text-muted-foreground">Offen: </span><strong>{formatNumber(totals.target - totals.received)} to</strong></div>
        </div>

        {positions.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Keine bezuschlagten Angebotspositionen vorhanden.</p>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>AVV</TableHead>
                  <TableHead className="min-w-[220px]">Position</TableHead>
                  <TableHead>Menge (Soll/Ist)</TableHead>
                  <TableHead>Wiegedatum</TableHead>
                  <TableHead>Buntmetallanteil (Soll/Ist)</TableHead>
                  <TableHead>Angebotspreis</TableHead>
                  <TableHead className="text-right">Aktionen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions.map((position) => {
                  const received = position.incomingGoodsReceipts.reduce((sum, receipt) => sum + receipt.quantity, 0)
                  const weightedMetal = position.incomingGoodsReceipts.reduce(
                    (sum, receipt) => sum + receipt.quantity * (receipt.metalShare ?? 0), 0
                  )
                  const actualMetal = received > 0
                    ? weightedMetal / received
                    : null
                  const positionTotal = position.materialValue == null ? null : position.materialValue * position.quantity

                  return (
                    <>
                      <TableRow key={position.id} className="bg-muted/40 font-medium">
                        <TableCell>{position.avv}</TableCell>
                        <TableCell className="max-w-[280px] whitespace-normal">
                          <div>{position.description}</div>
                          <div className="text-xs font-normal text-muted-foreground">Position {position.positionNo}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatNumber(position.quantity)} / {formatNumber(received)} to
                        </TableCell>
                        <TableCell>–</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {position.metalShare == null ? "–" : `${formatNumber(position.metalShare)} %`} / {actualMetal == null ? "–" : `${formatNumber(actualMetal)} %`}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div>{positionTotal == null ? "–" : formatEuro(positionTotal)}</div>
                          <div className="text-xs font-normal text-muted-foreground">{formatEuro(position.materialValue)} / to</div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="icon-sm" variant="outline" onClick={() => openNew(position)} aria-label="Wareneingang hinzufügen">
                            <Plus className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                      {position.incomingGoodsReceipts.length === 0 ? (
                        <TableRow key={`${position.id}-empty`}>
                          <TableCell colSpan={7} className="pl-8 text-sm text-muted-foreground">Noch keine Eingänge erfasst.</TableCell>
                        </TableRow>
                      ) : position.incomingGoodsReceipts.map((receipt) => (
                        <TableRow key={receipt.id}>
                          <TableCell className="text-muted-foreground">↳</TableCell>
                          <TableCell className="whitespace-normal">
                            <div className="text-sm">Wiegeschein {receipt.weighSlipNumber || "ohne Nummer"}</div>
                            {receipt.document && (
                              <Link href={`/api/documents/${receipt.document.id}`} target="_blank" className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                                <FileText className="h-3 w-3" /> {receipt.document.originalName}
                              </Link>
                            )}
                            {receipt.note && <div className="mt-1 text-xs text-muted-foreground">{receipt.note}</div>}
                          </TableCell>
                          <TableCell>{formatNumber(receipt.quantity)} to</TableCell>
                          <TableCell>{displayDate(receipt.receivedAt)}</TableCell>
                          <TableCell>{receipt.metalShare == null ? "–" : `${formatNumber(receipt.metalShare)} %`}</TableCell>
                          <TableCell>–</TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex gap-1">
                              <Button size="icon-sm" variant="ghost" onClick={() => openEdit(position, receipt)} aria-label="Wareneingang bearbeiten">
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button size="icon-sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => removeReceipt(receipt)} aria-label="Wareneingang löschen">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ReceiptDialog({
  position,
  receipt,
  pending,
  onSubmit,
}: {
  position: Position | null
  receipt: Receipt | null
  pending: boolean
  onSubmit: (formData: FormData) => void
}) {
  if (!position) return null

  return (
    <DialogContent className="sm:max-w-[520px]">
      <form action={onSubmit} className="space-y-5">
        <DialogHeader>
          <DialogTitle>{receipt ? "Wareneingang bearbeiten" : "Wareneingang erfassen"}</DialogTitle>
          <DialogDescription>
            {position.avv} · {position.description}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            Wiegedatum *
            <Input name="receivedAt" type="date" required defaultValue={dateForInput(receipt?.receivedAt)} />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Menge (to) *
            <Input name="quantity" type="number" min="0.001" step="0.001" required defaultValue={receipt?.quantity ?? ""} placeholder="z. B. 1,5" />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Wiegescheinnummer
            <Input name="weighSlipNumber" defaultValue={receipt?.weighSlipNumber ?? ""} placeholder="Nummer" />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Buntmetallanteil (%)
            <Input name="metalShare" type="number" min="0" max="100" step="0.01" defaultValue={receipt?.metalShare ?? ""} placeholder="z. B. 12" />
          </label>
        </div>

        <label className="block space-y-2 text-sm font-medium">
          Wiegeschein (PDF, JPG, PNG; max. 15 MB)
          <Input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" />
          {receipt?.document && <span className="block text-xs font-normal text-muted-foreground">Aktuell: {receipt.document.originalName}. Eine neue Datei ersetzt den bisherigen Wiegeschein.</span>}
        </label>

        <label className="block space-y-2 text-sm font-medium">
          Notiz
          <Input name="note" defaultValue={receipt?.note ?? ""} placeholder="Optional" />
        </label>

        <DialogFooter>
          <Button type="submit" disabled={pending}>{pending ? "Speichert …" : "Speichern"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
