/** Types for bin/help-table.js: the table the help and every usage line are printed from (#563). */

export declare const GROUPS: string[];

export interface CommandEntry {
  name: string;
  group: string;
  summary: string;
  /** The usage text, starting with `usage: flow-tower`. */
  usage: string;
  examples: string[];
  params: [string, string, string?][];
  docs: string;
}

export declare const COMMANDS: CommandEntry[];

/** The usage text of one table command, with its leading `flow-tower` replaced by `cli` when given. */
export declare function usageOf(name: string, cli?: string): string;
