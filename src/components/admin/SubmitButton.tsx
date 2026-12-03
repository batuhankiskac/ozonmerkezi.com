"use client";

import { useFormStatus } from "react-dom";

interface SubmitButtonProps {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  confirmMessage?: string;
  pending?: boolean;
  // Disables without switching to pendingText (e.g. a sibling action is running).
  disabled?: boolean;
}

export default function SubmitButton({
  children,
  pendingText = "Kaydediliyor...",
  className,
  confirmMessage,
  pending: pendingOverride,
  disabled = false,
}: SubmitButtonProps) {
  const status = useFormStatus();
  const pending = pendingOverride ?? status.pending;

  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={className}
      onClick={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) {
          event.preventDefault();
        }
      }}
    >
      {pending ? pendingText : children}
    </button>
  );
}
