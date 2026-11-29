'use client';

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

type DialogPlacement = 'sheet' | 'center';

interface DialogProps {
  /** id del título que nombra el diálogo (aria-labelledby). */
  labelledBy: string;
  onClose: () => void;
  /** `sheet`: sube desde abajo en el celular y se centra en pantallas grandes. */
  placement?: DialogPlacement;
  /** Permite desplazar el fondo cuando el contenido es más alto que la pantalla. */
  scrollable?: boolean;
  /** Capa por encima de otros diálogos (ej. confirmaciones sobre un modal). */
  zIndexClass?: string;
  children: React.ReactNode;
}

/**
 * Capa modal accesible: role="dialog", cierre con Escape y foco inicial dentro
 * del diálogo (devuelve el foco al elemento que lo abrió al cerrarse).
 */
export function Dialog({
  labelledBy,
  onClose,
  placement = 'sheet',
  scrollable = false,
  zIndexClass = 'z-50',
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  const placementClass =
    placement === 'sheet'
      ? 'items-end sm:items-center p-0 sm:p-4'
      : 'items-center p-4';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      onCancel={event => { event.preventDefault(); onClose(); }}
      className={`fixed inset-0 m-0 h-dvh w-full max-h-none max-w-none border-0 bg-transparent p-0 text-inherit backdrop:bg-ink/65 ${zIndexClass}`}
    >
      <div className={`flex h-full justify-center overscroll-contain ${placementClass} ${scrollable ? 'overflow-y-auto' : ''} [&>*]:max-h-full [&>*]:overflow-y-auto [&>*]:overscroll-contain`}>
        {children}
      </div>
    </dialog>
  );
}

interface CloseButtonProps {
  label: string;
  onClick: () => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** Botón cuadrado con una X, usado en la cabecera de los diálogos. */
export function CloseButton({ label, onClick, size = 'md', className = '' }: CloseButtonProps) {
  const sizeClass =
    size === 'sm' ? 'h-11 w-11 sm:h-8 sm:w-8 rounded-lg' : size === 'lg' ? 'h-11 w-11 sm:h-10 sm:w-10 rounded-xl' : 'h-11 w-11 sm:h-9 sm:w-9 rounded-xl';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`${sizeClass} shrink-0 border border-line inline-flex items-center justify-center cursor-pointer ${className}`}
    >
      <X className={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} />
    </button>
  );
}
