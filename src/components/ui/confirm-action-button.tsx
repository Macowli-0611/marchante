'use client';

import { useId, useRef, useState, type ButtonHTMLAttributes } from 'react';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  question: string;
  detail: string;
  keepLabel: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
};

export function ConfirmActionButton({ question, detail, keepLabel, confirmLabel, onConfirm, children, disabled, ...button }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function confirm() {
    if (locked.current || !dialog.current?.open) return;
    locked.current = true;
    dialog.current.close();
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <button {...button} type="button" disabled={disabled || busy} aria-haspopup="dialog" onClick={() => {
        dialog.current?.showModal();
        keep.current?.focus();
      }}>{children}</button>
      <dialog ref={dialog} aria-labelledby={id} aria-describedby={id + '-detail'}
        className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-line bg-paper p-5 text-ink shadow-xl backdrop:bg-black/45">
        <h2 id={id} className="font-display text-xl font-bold">{question}</h2>
        <p id={id + '-detail'} className="mt-2 text-sm text-ink-muted">{detail}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" ref={keep} autoFocus onClick={() => dialog.current?.close()}
            className="min-h-11 rounded-xl border border-line px-4 text-sm font-bold">{keepLabel}</button>
          <button type="button" onClick={confirm}
            className="min-h-11 rounded-xl bg-danger px-4 text-sm font-bold text-white">{confirmLabel}</button>
        </div>
      </dialog>
    </>
  );
}

