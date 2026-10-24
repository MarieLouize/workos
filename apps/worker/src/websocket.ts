import WebSocket from 'ws';

// Node 20 has no global WebSocket; Supabase's client constructs a Realtime
// client even when unused. Polyfill so the worker stays on Node 20.
if (!('WebSocket' in globalThis)) {
  (globalThis as unknown as { WebSocket: typeof WebSocket }).WebSocket = WebSocket;
}
