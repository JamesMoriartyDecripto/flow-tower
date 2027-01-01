/** Types for bin/cli-name.js: the command name a hint prints (#193). */

/** The hint suffix for the other machine: its checkout is unknown here. */
export declare const OTHER_MACHINE_SUFFIX: string;
/** `flow-tower` plus the other-machine suffix, for the server side's hints. */
export declare const OTHER_MACHINE_CLI: string;

/** POSIX single-quote a value; an embedded `'` becomes `'\''`. */
export declare function shellQuote(value: string): string;
/**
 * A path as one shell word: quoted only when it has a character outside the safe set. On win32 the quotes are
 * double (cmd.exe, PowerShell, Git Bash), or single when the path has a `$` or a backtick.
 */
export declare function shellPath(path: string, platform?: NodeJS.Platform): string;

/** `flow-tower` when it works from PATH, else `node <checkout>/bin/flow-tower.js`; `npx flow-tower` in an npx copy. */
export declare function cliName(options?: { env?: NodeJS.ProcessEnv; checkout?: string }): string;
/** The refusal printed by a command that would write into npx's temporary folder. */
export declare function npxRefusal(command: string): string;
