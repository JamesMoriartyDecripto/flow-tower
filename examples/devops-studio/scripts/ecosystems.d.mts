export interface Ecosystem {
  id: string;
  manifests: string[];
  locks: string[];
  tools: string[];
  pins: { file: string; re?: RegExp; floor?: boolean }[];
  ci: RegExp[];
  migrations: { tool: string; path?: RegExp; dep?: string }[];
}

export const ECOSYSTEMS: Ecosystem[];
