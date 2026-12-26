import { NextResponse } from 'next/server';
import { getDb, getDbStamp } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// SSE-поток «живого» обновления: присылает новый stamp базы при каждом изменении.
export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });

  const encoder = new TextEncoder();
  let closed = false;
  let interval = null;
  let lastStamp = getDbStamp();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event, data) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)); } catch {}
      };
      send('hello', { stamp: lastStamp, at: Date.now() });
      interval = setInterval(() => {
        if (closed) return;
        try {
          const stamp = getDbStamp();
          if (stamp !== lastStamp) {
            lastStamp = stamp;
            send('change', { stamp, at: Date.now() });
          } else {
            controller.enqueue(encoder.encode(': ping\n\n'));
          }
        } catch { cleanup(); }
      }, 2500);
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (interval) clearInterval(interval);
        try { controller.close(); } catch {}
      };
      request.signal?.addEventListener?.('abort', cleanup);
    },
    cancel() {
      closed = true;
      if (interval) clearInterval(interval);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
