"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  FileText,
  FolderKanban,
} from "lucide-react"

import { cn } from "@/lib/utils"

export function ProjectSidebar({
  projectId,
}: {
  projectId: string
}) {
  const pathname = usePathname()

  const items = [
    {
      title: "Projektübersicht",
      url: `/projekte/${projectId}`,
      icon: FolderKanban,
    },
    {
      title: "Dokumente",
      url: `/projekte/${projectId}/dokumente`,
      icon: FileText,
    },
  ]

  return (
    <aside className="w-full shrink-0 border-b bg-muted/20 p-3 lg:w-56 lg:border-b-0 lg:border-r lg:p-4">
      <div className="mb-3 px-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Projektbereich
        </p>
      </div>

      <nav className="flex gap-2 overflow-x-auto lg:flex-col">
        {items.map((item) => {
          const active = pathname === item.url

          return (
            <Link
              key={item.title}
              href={item.url}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-primary text-primary-foreground font-medium"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />

              <span>{item.title}</span>
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}