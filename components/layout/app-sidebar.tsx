
"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"

import {
  LayoutDashboard,
  FolderKanban,
  Settings,
  FileText,
} from "lucide-react"

export function AppSidebar() {
  const pathname = usePathname()

  const projectParts = pathname.split("/")
  const projectId =
    projectParts[1] === "projekte" && projectParts.length >= 3
      ? projectParts[2]
      : null

  const isProjectArea = pathname.startsWith("/projekte")

  return (
    <Sidebar>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>
            Firmenprogramm
          </SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/" />}
                  isActive={pathname === "/"}
                >
                  <LayoutDashboard />
                  <span>Dashboard</span>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/projekte" />}
                  isActive={isProjectArea}
                >
                  <FolderKanban />
                  <span>Projekte</span>
                </SidebarMenuButton>

                {projectId && (
                  <SidebarMenuSub>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton
                        render={
                          <Link href={`/projekte/${projectId}`} />
                        }
                        isActive={
                          pathname === `/projekte/${projectId}`
                        }
                      >
                        <FolderKanban />
                        <span>Projektübersicht</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>

                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton
                        render={
                          <Link href={`/projekte/${projectId}/dokumente`} />
                        }
                        isActive={pathname.startsWith(
                          `/projekte/${projectId}/dokumente`
                        )}
                      >
                        <FileText />
                        <span>Dokumente</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  </SidebarMenuSub>
                )}
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/einstellungen" />}
                  isActive={pathname.startsWith("/einstellungen")}
                >
                  <Settings />
                  <span>Einstellungen</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}
