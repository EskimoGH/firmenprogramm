import { getAvvDashboardData } from "@/services/dashboard.service"
import { AvvDashboardChart } from "@/components/dashboard/avv-dashboard-chart"

export default async function Dashboard() {
  const avvData = await getAvvDashboardData()

  return (
    <main className="p-8 space-y-8">

      <div>
        <h1 className="text-3xl font-semibold">
          Dashboard
        </h1>

        <p className="mt-2 text-muted-foreground">
          Willkommen im Firmenprogramm.
        </p>
      </div>

      <AvvDashboardChart avvData={avvData} />

    </main>
  )
}