"use client";

import { useActionState } from "react";
import { unscheduleArticleAction, type FormState } from "@/app/admin/actions";
import { useApprovalNotice } from "./ApprovalNotice";
import { safeAction } from "./safe-action";
import SubmitButton from "./SubmitButton";
import styles from "./ApprovalActions.module.css";

type StateWithSuccess = FormState & { success?: string };

export function UnscheduleForm({ id }: { id: string }) {
  const { actionsRef, notify } = useApprovalNotice<HTMLFormElement>();
  const [state, formAction, pending] = useActionState<
    StateWithSuccess,
    FormData
  >(async (previous, formData) => {
    const result: StateWithSuccess = await safeAction(() =>
      unscheduleArticleAction(previous, formData),
    );
    notify(result.success);
    return result;
  }, {});

  return (
    <form ref={actionsRef} action={formAction} className={styles.actions}>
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
    </form>
  );
}

export default UnscheduleForm;
