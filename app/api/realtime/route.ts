import { realtimeBus, type RealtimeEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const matchId = searchParams.get("matchId");
  const courtParam = searchParams.get("court");
  const courtFilter = courtParam ? Number(courtParam) : null;

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          // stream already closed
        }
      };

      send({ type: "connected", matchId, court: courtFilter, timestamp: new Date().toISOString() });

      const onEvent = (evt: RealtimeEvent) => {
        if (matchId && evt.matchId && evt.matchId !== matchId) return;
        if (courtFilter !== null && evt.court !== courtFilter) return;
        send(evt);
      };

      realtimeBus.on("event", onEvent);

      const ping = setInterval(() => {
        send({ type: "ping", timestamp: new Date().toISOString() });
      }, 25000);

      cleanup = () => {
        clearInterval(ping);
        realtimeBus.off("event", onEvent);
      };
    },
    cancel() {
      cleanup();
    },
  });

  req.signal.addEventListener("abort", () => cleanup());

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
