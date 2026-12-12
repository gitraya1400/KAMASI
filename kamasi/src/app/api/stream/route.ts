import {
  getPipelineBus,
  incrementSseClientCount,
  type PipelineStreamEvent,
} from "@/lib/pipeline/bus";
import { getDataFreshness } from "@/lib/magma/sync";
import { requireApi } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireApi(req);
  if (g.response) return g.response;
  const initialFreshness = await getDataFreshness();
  const encoder = new TextEncoder();
  const bus = getPipelineBus();

  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      incrementSseClientCount(1);

      const send = (evt: PipelineStreamEvent) => {
        try {
          const line = `event: ${evt.type}\ndata: ${JSON.stringify(evt)}\n\n`;
          controller.enqueue(encoder.encode(line));
        } catch {
          // Stream mungkin sudah ditutup
        }
      };

      // Kirim heartbeat awal berisi status freshness saat ini
      send({
        type: "heartbeat",
        timestamp: new Date().toISOString(),
        payload: { freshness: initialFreshness },
      });

      const onBusEvent = (evt: PipelineStreamEvent) => send(evt);
      bus.on("event", onBusEvent);

      const heartbeatTimer = setInterval(() => {
        void getDataFreshness()
          .then((f) =>
            send({
              type: "heartbeat",
              timestamp: new Date().toISOString(),
              payload: { mode: f.mode },
            })
          )
          .catch(() => {});
      }, 25_000);

      cleanup = () => {
        clearInterval(heartbeatTimer);
        bus.off("event", onBusEvent);
        incrementSseClientCount(-1);
        try {
          controller.close();
        } catch {
          // Abaikan jika sudah tertutup
        }
      };

      req.signal.addEventListener("abort", () => {
        cleanup?.();
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
