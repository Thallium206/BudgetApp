import type { ReactNode } from "react";
import {
  ArrowDownUp,
  ChartNoAxesCombined,
  House,
  Plus,
  Settings2,
  Upload,
  WalletCards,
} from "lucide-react";
import { ProjectNotes } from "../features/notes/ProjectNotes";
import { formatCount } from "../shared/formatters";
import "./appFrame.css";

export type AppView =
  "dashboard" | "overview" | "graphs" | "categories" | "imports";
const destinations = [
  {
    id: "dashboard",
    label: "Tableau de bord",
    description: "L’essentiel de ton budget, au même endroit.",
    icon: House,
  },
  {
    id: "overview",
    label: "Opérations",
    description: "Retrouve, classe et ajuste tes transactions.",
    icon: ArrowDownUp,
  },
  {
    id: "graphs",
    label: "Analyses",
    description: "Explore l’évolution de tes comptes et de tes dépenses.",
    icon: ChartNoAxesCombined,
  },
  {
    id: "imports",
    label: "Import & export",
    description: "Ajoute tes relevés et garde une copie de ton budget.",
    icon: Upload,
  },
  {
    id: "categories",
    label: "Réglages",
    description: "Tes comptes, tes catégories, tes règles.",
    icon: Settings2,
  },
] as const;

export function AppFrame({
  activeView,
  transactionCount,
  onNavigate,
  onAddTransaction,
  children,
}: {
  activeView: AppView;
  transactionCount: number;
  onNavigate: (view: AppView) => void;
  onAddTransaction: () => void;
  children: ReactNode;
}) {
  const current = destinations.find(
    (destination) => destination.id === activeView,
  )!;
  return (
    <div className="budget-layout">
      <a className="skip-content" href="#budget-content">
        Aller au contenu
      </a>
      <aside className="budget-sidebar">
        <div className="budget-wordmark">
          <WalletCards aria-hidden="true" size={27} />
          <span>
            BudgetApp<small>UN PEU PLUS DE CLARTÉ.</small>
          </span>
        </div>
        <nav className="budget-navigation" aria-label="Navigation principale">
          {destinations.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              onClick={() => onNavigate(id)}
              aria-current={id === activeView ? "page" : undefined}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="budget-sidebar-footer">
          <ProjectNotes />
          <p>
            Un budget à ton image.
            <br />
            <span>{formatCount(transactionCount, "opération")}</span>
          </p>
        </div>
      </aside>
      <main className="budget-main" id="budget-content" tabIndex={-1}>
        <header className="budget-page-header">
          <div>
            <p className="eyebrow">MON ESPACE PERSONNEL</p>
            <h1>{current.label}</h1>
            <p>{current.description}</p>
          </div>
          <button
            className="primary-button budget-add"
            type="button"
            onClick={onAddTransaction}
          >
            <Plus size={18} aria-hidden="true" />
            Ajouter une opération
          </button>
        </header>
        {children}
      </main>
    </div>
  );
}
