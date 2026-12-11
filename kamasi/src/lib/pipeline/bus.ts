import { EventEmitter } from "node:events";

export type PipelineEventType =
  | "sync_complete"
  | "lembar_created"
  | "konfirmasi_updated"
  | "laporan_updated"
  | "kolaborasi_updated"
  | "new_alert"
  | "heartbeat";

export interface PipelineStreamEvent {
  type: PipelineEventType;
  timestamp: string;
  payload: Record<string, unknown>;
}

declare global {
  var __siagaOpsPipelineBus: EventEmitter | undefined;
  var __siagaOpsSseClientCount: number | undefined;
}

export function getPipelineBus(): EventEmitter {
  if (!globalThis.__siagaOpsPipelineBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(100);
    globalThis.__siagaOpsPipelineBus = bus;
  }
  return globalThis.__siagaOpsPipelineBus;
}

export function getSseClientCount(): number {
  return globalThis.__siagaOpsSseClientCount ?? 0;
}

export function incrementSseClientCount(delta: number): void {
  const next = Math.max(0, (globalThis.__siagaOpsSseClientCount ?? 0) + delta);
  globalThis.__siagaOpsSseClientCount = next;
}

export function emitPipelineEvent(
  type: PipelineEventType,
  payload: Record<string, unknown>
): void {
  const evt: PipelineStreamEvent = {
    type,
    timestamp: new Date().toISOString(),
    payload,
  };
  getPipelineBus().emit("event", evt);
}
