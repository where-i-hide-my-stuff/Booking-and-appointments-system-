"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cancelAction, markOutcomeAction } from "./actions";

/** Buttons shown next to an appointment. The server re-checks every permission and rule. */
export function AppointmentActions({
  id,
  canCancel,
  canClose,
}: {
  id: string;
  canCancel: boolean;
  canClose: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function run(fn: () => ReturnType<typeof cancelAction>) {
    setError(undefined);
    startTransition(async () => {
      const result = await fn();
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        {canClose && (
          <>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => markOutcomeAction(id, "completed"))}>
              Mark completed
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => markOutcomeAction(id, "no_show"))}>
              No-show
            </Button>
          </>
        )}
        {canCancel && (
          <Button
            size="sm"
            variant="danger"
            disabled={pending}
            onClick={() => {
              if (window.confirm("Cancel this appointment?")) run(() => cancelAction(id));
            }}
          >
            Cancel
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="max-w-xs text-right text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
