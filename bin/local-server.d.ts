export function localServerFile(home: string): string;
export interface LocalServerRecord {
  file: string;
  url: string;
  pid: number;
  instance?: string;
  service: boolean;
  startedAt: string;
  entries: string[];
}
export interface LocalServerStatus extends LocalServerRecord {
  verified: boolean;
}
export interface Identity {
  pid: number;
  instance: string | null;
}
export function writeLocalServer(options: { home?: string; url: string; pid: number; instance?: string; entries?: string[]; service?: boolean }): void;
export function portAnswers(url: string): Promise<boolean>;
export function identityAt(url: string): Promise<Identity | undefined>;
export function answersAs(record: LocalServerRecord): Promise<boolean>;
export function localServerStatus(options?: { env?: Record<string, string | undefined>; home?: string }): Promise<LocalServerStatus[]>;
export function listLocalServers(options?: { env?: Record<string, string | undefined>; home?: string }): Promise<LocalServerRecord[]>;
export function clearLocalServer(options: { home?: string; pid: number }): void;
export function localServerUrl(options?: { env?: Record<string, string | undefined>; home?: string }): string | undefined;
export function recordLocalServer(options: { env: Record<string, string | undefined>; bindHost: string; port: string | number; entries: string[] }): void;
