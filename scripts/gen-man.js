import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { manual } from '../bin/help.js';

/** Escapes one line for roff: a backslash becomes \e, and a leading dot or quote is kept from being read as a request. */
const roffLine = (line) => line.replaceAll('\\', '\\e').replace(/^([.'])/, '\\&$1');

/** The roff manual generated from the table: the full plain-text manual, preformatted so its columns stay. */
export function roffManual() {
  return `.TH FLOW-TOWER 1\n.nf\n${manual().split('\n').map(roffLine).join('\n')}\n.fi\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync('man/flow-tower.1', roffManual());
  console.log('man/flow-tower.1 written');
}
