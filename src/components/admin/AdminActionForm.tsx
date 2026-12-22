"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/app/admin/actions";
import { IMAGE_TOO_LARGE_MESSAGE, MAX_UPLOAD_BYTES } from "@/lib/validation";
import { safeAction } from "./safe-action";
import SubmitButton, { useInteractive } from "./SubmitButton";
import { useLeaveWarning } from "./useLeaveWarning";
import styles from "./AdminForm.module.css";

interface AdminActionFormProps {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  children: React.ReactNode;
}

export default function AdminActionForm({
  action,
  submitLabel,
  children,
}: AdminActionFormProps) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    (previous, formData) => safeAction(() => action(previous, formData)),
    {},
  );
  const [clientError, setClientError] = useState<string | null>(null);
  const error = clientError ?? state.error;
  // Until the page is interactive, React would put the saved text back over what
  // was typed, and a submit would reload the page without it. Text typed while
  // saving would be lost too.
  const interactive = useInteractive();
  // Disabling the fields takes the focus away; it returns if saving fails.
  const focused = useRef<Element | null>(null);
  const unsaved = useRef(false);
  useLeaveWarning(unsaved);
  useEffect(() => {
    if (state.error) unsaved.current = true;
    if (!state.error || document.activeElement !== document.body) return;
    if (focused.current instanceof HTMLElement) focused.current.focus();
  }, [state]);

  // Form action yerine onSubmit kullanılır; böylece hata durumunda React
  // formu sıfırlamaz ve girilen içerik kaybolmaz.
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    // Sunucu gövde sınırına takılmadan önce büyük görseller burada reddedilir.
    const image = formData.get("image");
    if (image instanceof File && image.size > MAX_UPLOAD_BYTES) {
      setClientError(IMAGE_TOO_LARGE_MESSAGE);
      return;
    }
    setClientError(null);
    focused.current = document.activeElement;
    unsaved.current = false;
    startTransition(() => formAction(formData));
  };

  return (
    <form
      onSubmit={handleSubmit}
      onInput={() => {
        unsaved.current = true;
      }}
      className={styles.form}
    >
      <fieldset disabled={!interactive || pending} className={styles.fields}>
        {children}
      </fieldset>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <SubmitButton className={styles.button} pending={pending} disabled={!interactive}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
