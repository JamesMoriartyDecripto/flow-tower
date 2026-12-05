export interface PlatformFile { path: string; read(): string | null }
export interface PlatformHit { card: string; step: string; path: string; line: number | null }
export function detectPlatform(files: PlatformFile[]): PlatformHit[];
