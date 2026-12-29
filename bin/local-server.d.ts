export function localServerFile(home: string): string;
export interface LocalServerRecord {
  file: string;
  url: string;
  pid: number;
  instance?: string;
  startedAt: string;
  entries: string[];
}
export function writeLocalServer(options: { home?: string; url: string; pid: number; instance?: string; entries?: string[] }): void;
export function listLocalServers(options?: { env?: Record<string, string | undefined>; home?: string }): Promise<LocalServerRecord[]>;
export function clearLocalServer(options: { home?: string; pid: number }): void;
export function localServerUrl(options?: { env?: Record<string, string | undefined>; home?: string }): string | undefined;
export function recordLocalServer(options: { env: Record<string, string | undefined>; bindHost: string; port: string | number; entries: string[] }): void;
