import WebSocket from 'ws';

// Node 20 has no global WebSocket; Supabase constructs Realtime clients even when unused.
if (!('WebSocket' in globalThis)) {
  (globalThis as unknown as { WebSocket: typeof WebSocket }).WebSocket = WebSocket;
}
