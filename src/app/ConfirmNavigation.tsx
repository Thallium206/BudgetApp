import { ConfirmDialog } from "../shared/ConfirmDialog";

export function ConfirmNavigation(props: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      {...props}
      title="Garder tes changements ?"
      description="Cette opération n’est pas encore enregistrée. Reste sur la page pour la terminer, ou quitte en abandonnant la saisie."
      confirmLabel="Abandonner et quitter"
    />
  );
}
