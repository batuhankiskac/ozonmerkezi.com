"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/admin/actions";
import { safeAction } from "./safe-action";
import SubmitButton from "./SubmitButton";
import styles from "./AdminContentList.module.css";

interface DeleteContentFormProps {
  id: string;
  title: string;
  deleteAction: (id: string) => Promise<FormState>;
}

// Silme sunucu hatası dönerse mesaj bu kayıt satırında gösterilir.
export default function DeleteContentForm({
  id,
  title,
  deleteAction,
}: DeleteContentFormProps) {
  const [state, formAction] = useActionState<FormState, FormData>(
    () => safeAction(() => deleteAction(id)),
    {},
  );

  return (
    <form action={formAction} className={styles.deleteForm}>
      <SubmitButton
        className={styles.deleteButton}
        pendingText="Siliniyor..."
        ariaLabel={`Sil: ${title}`}
        confirmMessage={`“${title}” kalıcı olarak silinecek. Emin misiniz?`}
      >
        Sil
      </SubmitButton>
      {state.error && (
        <p className={styles.deleteError} role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
