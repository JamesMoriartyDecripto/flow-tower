/** The headers of a JSON request to /api/voice from this page: src/server/voice.ts refuses POSTs without the marker. */
export const voiceHeaders = { 'Content-Type': 'application/json', 'x-flow-tower-voice': '1' };
