import { ConfirmDialog } from "../../shared/ConfirmDialog";

export function ConfirmDiscardDraft(props: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      {...props}
      title="Abandonner les modifications ?"
      description="Tes modifications ne sont pas encore enregistrées. Tu peux reprendre la saisie ou les abandonner pour poursuivre l’action demandée."
      confirmLabel="Abandonner les modifications"
    />
  );
}
