'use client';

import * as React from 'react';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { Alert, Button } from '@/components/ui';
import type { VariantProps } from 'class-variance-authority';
import type { buttonVariants } from '@/components/ui';
import { useModal } from '@/components/modal';

export type ActionState = { error?: string; details?: string[]; ok?: string } | null;

export function SubmitButton({
  children,
  pendingLabel,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

/**
 * A form bound to a server action that returns ActionState; shows errors inline.
 * Inside a <Modal>, a successful result closes the modal and shows a toast.
 */
export function ActionForm({
  action,
  children,
  className,
  confirm,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const modal = useModal();

  React.useEffect(() => {
    if (state?.ok && modal) modal.close(state.ok);
  }, [state, modal]);

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {state?.error ? (
        <Alert tone="red" className="mt-3">
          <p className="font-medium">{state.error}</p>
          {state.details?.length ? (
            <ul className="mt-1 list-disc pl-5">
              {state.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}
      {state?.ok && !modal ? (
        <Alert tone="green" className="mt-3">
          {state.ok}
        </Alert>
      ) : null}
    </form>
  );
}
