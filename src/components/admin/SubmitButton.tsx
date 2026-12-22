"use client";

import { useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";

// False in the server's HTML and until the page is interactive.
export const useInteractive = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

interface SubmitButtonProps {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  confirmMessage?: string;
  ariaLabel?: string;
  pending?: boolean;
  // Disables without switching to pendingText (e.g. a sibling action is running).
  disabled?: boolean;
}

export default function SubmitButton({
  children,
  pendingText = "Kaydediliyor...",
  className,
  confirmMessage,
  ariaLabel,
  pending: pendingOverride,
  disabled = false,
}: SubmitButtonProps) {
  const status = useFormStatus();
  const pending = pendingOverride ?? status.pending;
  // React sends a form that was submitted too early later on, without asking.
  const interactive = useInteractive();
  const mustWait = Boolean(confirmMessage) && !interactive;

  return (
    <button
      type="submit"
      disabled={pending || disabled || mustWait}
      className={className}
      aria-label={pending ? undefined : ariaLabel}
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
