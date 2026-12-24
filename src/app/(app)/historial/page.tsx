import { HistoryView } from "@/components/history/HistoryView";

export const metadata = {
  title: "Historial",
  description: "Historial completo de operaciones reales de Racha, con edición y borrado.",
};

export default function HistoryPage() {
  return <HistoryView />;
}
