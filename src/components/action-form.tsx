"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

type FieldErrors = Record<string, string[]>;

/**
 * A form wired to a server action. Unlike a plain `<form action>`, it keeps what the user typed
 * when validation fails, and shows field-level errors from the server.
 */
export function ActionForm<T extends object>({
  action,
  children,
  submitLabel,
  pendingLabel = "Saving…",
  resetOnSuccess = false,
  successMessage = "Saved",
  onSuccess,
  className,
}: {
  action: (fd: FormData) => Promise<ActionResult<T>>;
  children: (errors: FieldErrors) => React.ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  resetOnSuccess?: boolean;
  successMessage?: string;
  onSuccess?: (result: { ok: true } & T) => void;
  className?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);

  return (
    <form
      ref={formRef}
      noValidate
      className={className ?? "space-y-4"}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        setError(undefined);
        setSaved(false);
        startTransition(async () => {
          const result = await action(data);
          if (result.ok) {
            setFieldErrors({});
            setSaved(true);
            if (resetOnSuccess) form.reset();
            onSuccess?.(result);
          } else {
            setError(result.error);
            setFieldErrors(result.fieldErrors ?? {});
          }
        });
      }}
    >
      {children(fieldErrors)}
      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        {saved && !pending && (
          <span role="status" className="text-sm text-success">
            {successMessage}
          </span>
        )}
      </div>
    </form>
  );
}
