import { AnalyticsPageView } from "@/components/analytics/AnalyticsPageView";

export const metadata = {
  title: "Análisis",
  description:
    "Motor estadístico de Racha: salud de cuenta, edge por operación, riesgo diario, desgloses, rachas y análisis de día siguiente.",
};

export default function AnalyticsPage() {
  return <AnalyticsPageView />;
}
