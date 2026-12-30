/** Types for bin/vite-config.js, so tests and tooling can import the plain-JS helper. */

import type { InlineConfig } from 'vite';

export function installedAssets(pkgRoot: string): string[];
export function viewerAssets(pkgRoot: string, cacheDir: string): { assets: string[]; cacheDir?: string; viteClient?: string };
export function cacheDirFor(pkgRoot: string, port: number | string, env: NodeJS.ProcessEnv): string;
export function serveConfig(pkgRoot: string, overrides: InlineConfig): Promise<InlineConfig>;
