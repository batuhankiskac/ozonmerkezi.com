"use client";

import { startTransition, useActionState, useState } from "react";
import {
  approveArticleAction,
  rejectArticleAction,
  type FormState,
} from "@/app/admin/actions";
import { useApprovalNotice } from "./ApprovalNotice";
import { safeAction } from "./safe-action";
import SubmitButton from "./SubmitButton";
import styles from "./ApprovalActions.module.css";

type StateWithSuccess = FormState & { success?: string };

export function ApprovalActions({ id }: { id: string }) {
  const notify = useApprovalNotice();
  const [approveState, approveForm, approving] = useActionState<
    StateWithSuccess,
    FormData
  >(async (state, formData) => {
    const result: StateWithSuccess = await safeAction(() =>
      approveArticleAction(state, formData),
    );
    notify(result.success ?? "");
    return result;
  }, {});
  const [rejectState, rejectForm, rejecting] = useActionState<
    StateWithSuccess,
    FormData
  >(async (state, formData) => {
    const result: StateWithSuccess = await safeAction(() =>
      rejectArticleAction(state, formData),
    );
    notify(result.success ?? "");
    return result;
  }, {});
  const [rejectOpen, setRejectOpen] = useState(false);
  const busy = approving || rejecting;
  const error = approveState.error ?? rejectState.error;

  // onSubmit instead of a form action: React resets the form after an action,
  // which would lose the typed note when rejecting fails.
  const handleReject = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => rejectForm(formData));
  };

  return (
    <div className={styles.actions}>
      <div className={styles.row}>
        <form action={approveForm} className={styles.form}>
          <input type="hidden" name="id" value={id} />
          <SubmitButton
            className={styles.approve}
            pendingText="Onaylanıyor..."
            pending={approving}
            disabled={busy}
          >
            Onayla
          </SubmitButton>
        </form>
        <button
          type="button"
          className={styles.reject}
          disabled={busy}
          aria-expanded={rejectOpen}
          onClick={() => setRejectOpen((open) => !open)}
        >
          Reddet
        </button>
      </div>

      {rejectOpen && (
        <form onSubmit={handleReject} className={styles.rejectForm}>
          <input type="hidden" name="id" value={id} />
          <label htmlFor={`note-${id}`}>Red notu (isteğe bağlı)</label>
          <textarea
            id={`note-${id}`}
            name="note"
            rows={3}
            maxLength={1000}
            placeholder="Neden reddedildiğini kısaca yazabilirsiniz."
            disabled={busy}
          />
          <SubmitButton
            className={styles.confirmReject}
            pendingText="Reddediliyor..."
            pending={rejecting}
            disabled={busy}
          >
            Reddi onayla
          </SubmitButton>
        </form>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default ApprovalActions;
