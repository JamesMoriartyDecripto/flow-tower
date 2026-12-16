/** The one browser launcher of the CLI's printed documents. */

/** The flags that let headless Chromium use a GPU through ANGLE's OpenGL backend (playwright.config.ts reads it). */
export const GPU_ARGS = ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'];

/** The slice of Playwright's Browser and Page this module uses; the real objects satisfy it. */
export interface PageLike {
  evaluate(expression: string): Promise<unknown>;
  close(): Promise<void>;
}
export interface BrowserLike {
  newPage(): Promise<PageLike>;
  close(): Promise<void>;
}
export interface LaunchOptions { args?: string[]; channel?: string }
/** The launch function; generic so callers get back their own browser type (Playwright's, with page methods). */
export type LaunchFn<B extends BrowserLike = BrowserLike> = (options: LaunchOptions) => Promise<B>;

/** The bundled Chromium first, then the installed Chrome. Null when neither starts. */
export async function launchChromium<B extends BrowserLike>(launch: LaunchFn<B>): Promise<B | null> {
  try {
    return await launch({});
  } catch {
    try {
      return await launch({ channel: 'chrome' });
    } catch {
      return null;
    }
  }
}
