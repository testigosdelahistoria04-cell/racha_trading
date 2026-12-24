import { PortfoliosManager } from "@/components/portfolios/PortfoliosManager";

export const metadata = {
  title: "Cuentas",
  description:
    "Gestión completa de portafolios de Racha: capital, riesgo, drawdowns, interés compuesto y activos vinculados.",
};

export default function AccountsPage() {
  return <PortfoliosManager />;
}
