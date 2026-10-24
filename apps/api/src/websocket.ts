import WebSocket from 'ws';

// Supabase Realtime expects a global WebSocket. Node 20 does not provide one.
// We never subscribe to Realtime from the API, but createClient still constructs
// the client, so polyfill it to keep Node 20 supported.
if (!('WebSocket' in globalThis)) {
  (globalThis as unknown as { WebSocket: typeof WebSocket }).WebSocket = WebSocket;
}
