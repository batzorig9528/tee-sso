'use client';

import * as React from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type { VariantProps } from 'class-variance-authority';
import { Button, type buttonVariants } from '@/components/ui';
import { cn } from '@/lib/utils';

type ModalCtx = { close: (okMessage?: string) => void };
const ModalContext = React.createContext<ModalCtx | null>(null);
export const useModal = () => React.useContext(ModalContext);

const SIZES = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

/**
 * Button-triggered modal built on the native <dialog> element:
 * focus trap, Esc to close and inert background come from the browser.
 * Forms inside (ActionForm) close it on success and a toast confirms the result.
 */
export function Modal({
  trigger,
  title,
  description,
  icon,
  size = 'md',
  children,
  variant,
  triggerSize,
  triggerClassName,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  size?: keyof typeof SIZES;
  children: React.ReactNode;
  triggerClassName?: string;
  triggerSize?: VariantProps<typeof buttonVariants>['size'];
} & Pick<VariantProps<typeof buttonVariants>, 'variant'>) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [open, setOpen] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);
  // Remount the body each time it opens so forms start clean.
  const [generation, setGeneration] = React.useState(0);
  const titleId = React.useId();

  const show = () => {
    setGeneration((g) => g + 1);
    setOpen(true);
    ref.current?.showModal();
  };
  const ctx = React.useMemo<ModalCtx>(
    () => ({
      close: (ok) => {
        ref.current?.close();
        if (ok) setToast(ok);
      },
    }),
    [],
  );

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <>
      <Button type="button" variant={variant} size={triggerSize} className={triggerClassName} onClick={show} aria-haspopup="dialog">
        {trigger}
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close(); // backdrop click
        }}
        className={cn(
          'm-auto w-[calc(100%-2rem)] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-tee-ink/50 backdrop:backdrop-blur-sm',
          'open:animate-in open:fade-in-0 open:zoom-in-95',
          SIZES[size],
        )}
      >
        {open ? (
          <ModalContext.Provider value={ctx}>
            <div className="tee-stripe h-1.5 rounded-t-2xl" aria-hidden />
            <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
              <div className="flex items-start gap-3">
                {icon ? <span className="mt-0.5 rounded-xl bg-[#F4B400]/15 p-2 text-[#a07400] [&_svg]:size-5">{icon}</span> : null}
                <div>
                  <h2 id={titleId} className="text-lg font-semibold">
                    {title}
                  </h2>
                  {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
                </div>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={() => ctx.close()} aria-label="Хаах">
                <X />
              </Button>
            </div>
            <div key={generation} className="max-h-[75dvh] overflow-y-auto px-6 py-5">
              {children}
            </div>
          </ModalContext.Provider>
        ) : null}
      </dialog>
      {toast ? (
        <div
          role="status"
          className="animate-in fade-in-0 slide-in-from-bottom-4 fixed right-6 bottom-6 z-50 flex items-center gap-2 rounded-xl border border-[#0F9D38]/30 bg-card px-4 py-3 text-sm font-medium shadow-xl"
        >
          <CheckCircle2 className="size-5 text-tee-green" aria-hidden /> {toast}
        </div>
      ) : null}
    </>
  );
}

/** Footer row for modal forms: cancel + submit, aligned right. */
export function ModalActions({ children }: { children: React.ReactNode }) {
  const modal = useModal();
  return (
    <div className="mt-6 flex justify-end gap-2 border-t pt-4">
      {modal ? (
        <Button type="button" variant="outline" onClick={() => modal.close()}>
          Болих
        </Button>
      ) : null}
      {children}
    </div>
  );
}
