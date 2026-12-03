"use client";

import { useActionState } from "react";
import { unscheduleArticleAction, type FormState } from "@/app/admin/actions";
import SubmitButton from "./SubmitButton";
import styles from "./ApprovalActions.module.css";

type StateWithSuccess = FormState & { success?: string };

export function UnscheduleForm({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<
    StateWithSuccess,
    FormData
  >(unscheduleArticleAction, {});

  return (
    <form action={formAction} className={styles.actions}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton
        className={styles.reject}
        pendingText="Geri alınıyor..."
        pending={pending}
      >
        Sıraya geri al
      </SubmitButton>
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className={styles.success} role="status">
          {state.success}
        </p>
      )}
    </form>
  );
}

export default UnscheduleForm;
