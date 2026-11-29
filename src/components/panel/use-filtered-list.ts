'use client';

import { useEffect, useRef, useState } from 'react';

type Patch<Q> = Partial<Q> | ((current: Q) => Partial<Q>);

export function useFilteredList<Q extends object, D>(
  initialQuery: Q,
  initialData: D,
  load: (query: Q, signal: AbortSignal) => Promise<D>,
) {
  const current = useRef(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [data, setData] = useState(initialData);
  const [status, setStatus] = useState<'ready' | 'loading' | 'error'>('ready');
  const active = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => {
    clearTimeout(timer.current);
    active.current?.abort();
  }, []);

  async function refresh(patch: Patch<Q> = {}, delaySearch = false) {
    clearTimeout(timer.current);
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const next = { ...current.current, ...(typeof patch === 'function' ? patch(current.current) : patch) };
    current.current = next;
    setQuery(next);
    setStatus('loading');

    async function run() {
      try {
        const result = await load(next, controller.signal);
        if (controller.signal.aborted) return;
        setData(result);
        setStatus('ready');
      } catch {
        if (!controller.signal.aborted) setStatus('error');
      }
    }

    if (delaySearch) timer.current = setTimeout(run, 250);
    else await run();
  }

  return { query, data, setData, status, refresh };
}
