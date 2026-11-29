import React from 'react';

export function ListRequestStatus({ status, subject, onRetry }: {
  status: 'loading' | 'error';
  subject: 'productos' | 'clientes';
  onRetry: () => void;
}) {
  return (
    <div className="card-boleto flex flex-wrap items-center justify-between gap-3 p-4">
      <p role="status" className="text-sm text-ink-muted">
        {status === 'loading' ? `Buscando ${subject}…` : `No se pudieron cargar los ${subject}. Revisa tu conexión.`}
      </p>
      {status === 'error' && (
        <button type="button" onClick={onRetry} className="min-h-11 rounded-xl border border-line px-4 text-sm font-bold">Reintentar</button>
      )}
    </div>
  );
}
