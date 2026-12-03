"use client";

import { useActionState, useState } from "react";
import {
  approveArticleAction,
  rejectArticleAction,
  type FormState,
} from "@/app/admin/actions";
import SubmitButton from "./SubmitButton";
import styles from "./ApprovalActions.module.css";

type StateWithSuccess = FormState & { success?: string };

export function ApprovalActions({ id }: { id: string }) {
  const [approveState, approveForm, approving] = useActionState<
    StateWithSuccess,
    FormData
  >(approveArticleAction, {});
  const [rejectState, rejectForm, rejecting] = useActionState<
    StateWithSuccess,
    FormData
  >(rejectArticleAction, {});
  const [rejectOpen, setRejectOpen] = useState(false);
  const busy = approving || rejecting;
  const error = approveState.error ?? rejectState.error;
  const success = approveState.success ?? rejectState.success;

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
        <form action={rejectForm} className={styles.rejectForm}>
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
      {success && (
        <p className={styles.success} role="status">
          {success}
        </p>
      )}
    </div>
  );
}

export default ApprovalActions;
