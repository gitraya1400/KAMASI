"use client";

import { useEffect, useRef, useState } from "react";

export type StreamEventType =
  | "heartbeat"
  | "sync_complete"
  | "lembar_created"
  | "konfirmasi_updated"
  | "laporan_updated"
  | "tugas_updated"
  | "new_alert";

export interface StreamEventMessage {
  type: StreamEventType;
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface UsePipelineStreamOptions {
  /** false = jangan membuka koneksi (mis. sebelum masuk, karena /api/stream wajib sesi). */
  enabled?: boolean;
  onEvent?: (evt: StreamEventMessage) => void;
}

export function usePipelineStream(options?: UsePipelineStreamOptions) {
  const enabled = options?.enabled ?? true;
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [lastEvent, setLastEvent] = useState<StreamEventMessage | null>(null);
  const onEventRef = useRef(options?.onEvent);

  useEffect(() => {
    onEventRef.current = options?.onEvent;
  }, [options?.onEvent]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || typeof EventSource === "undefined") {
      return;
    }

    const es = new EventSource("/api/stream");

    const handleEvent = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as StreamEventMessage;
        setStatus("connected");
        setLastEvent(parsed);
        onEventRef.current?.(parsed);
      } catch {
        setStatus("connected");
      }
    };

    es.onopen = () => setStatus("connected");
    es.onerror = () => setStatus("disconnected");

    const eventTypes: StreamEventType[] = [
      "heartbeat",
      "sync_complete",
      "lembar_created",
      "konfirmasi_updated",
      "laporan_updated",
      "tugas_updated",
      "new_alert",
    ];

    for (const t of eventTypes) {
      es.addEventListener(t, handleEvent);
    }

    return () => {
      for (const t of eventTypes) {
        es.removeEventListener(t, handleEvent);
      }
      es.close();
    };
  }, [enabled]);

  return { status: enabled ? status : ("disconnected" as const), lastEvent };
}
