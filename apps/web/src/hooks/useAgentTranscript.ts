import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "../lib/api";
import type { AgentKind, TranscriptPage } from "../types/agents";

export function useAgentTranscript(taskId: string, kind: AgentKind, revision: number) {
  const [page, setPage] = useState<TranscriptPage | null>(null);
  const [error, setError] = useState("");
  const [loadingOlder, setLoadingOlder] = useState(false);
  const refreshRef = useRef<() => void>(() => undefined);
  const olderRef = useRef<() => Promise<void>>(async () => undefined);
  useEffect(() => {
    setPage(null); setError(""); setLoadingOlder(false);
    if (!taskId) return;
    const controller = new AbortController();
    let current: TranscriptPage | null = null, busy = false, loadedOlder = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async (before?: string) => {
      if (busy || controller.signal.aborted) return;
      busy = true;
      try {
        const value = await api<TranscriptPage>(`/api/agent-discussions/${taskId}/agents/${kind}/transcript${before ? `?before=${encodeURIComponent(before)}` : ""}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const reset = !current || current.generation !== value.generation;
        if (reset) loadedOlder = false;
        if (before && !reset) loadedOlder = true;
        const entries = new Map((reset ? [] : current!.entries).map(entry => [entry.id, entry]));
        for (const entry of value.entries) entries.set(entry.id, entry);
        current = { ...value, entries: [...entries.values()].sort((a, b) => a.order - b.order),
          previousCursor: before || !loadedOlder ? value.previousCursor : current!.previousCursor };
        setPage(current); setError("");
      } catch (reason) { if (!controller.signal.aborted) setError(errorMessage(reason)); }
      finally { busy = false; }
    };
    refreshRef.current = () => { timer ??= setTimeout(() => { timer = undefined; void read(); }, 300); };
    olderRef.current = async () => {
      if (!current?.previousCursor || busy) return;
      setLoadingOlder(true); try { await read(current.previousCursor); } finally { if (!controller.signal.aborted) setLoadingOlder(false); }
    };
    void read();
    const interval = setInterval(() => void read(), 2000);
    return () => { controller.abort(); clearInterval(interval); clearTimeout(timer); refreshRef.current = () => undefined; olderRef.current = async () => undefined; };
  }, [taskId, kind]);
  useEffect(() => { refreshRef.current(); }, [revision]);
  const refresh = useCallback(() => refreshRef.current(), []);
  const older = useCallback(() => olderRef.current(), []);
  return { page, error, refresh, older, loadingOlder };
}
