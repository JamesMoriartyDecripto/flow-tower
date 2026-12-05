import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'

const studio = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'devops-studio')
const cardsDir = join(studio, 'cards')
const files = readdirSync(cardsDir).filter((f) => /^[^-]+-.+\.md$/.test(f) && f !== 'README.md').sort()

interface Line { n: number; text: string }

// Lines outside fenced code blocks: the README template shows headings and links inside fences.
function proseLines(src: string): Line[] {
  let fenced = false
  const out: Line[] = []
  src.split('\n').forEach((text, i) => {
    if (/^\s*```/.test(text)) { fenced = !fenced; return }
    if (!fenced) out.push({ n: i + 1, text })
  })
  return out
}

const cards = files.map((file) => {
  const src = readFileSync(join(cardsDir, file), 'utf8')
  return { file, src, lines: proseLines(src) }
})

const SECTIONS = ['Short answer', 'The ladder', 'Default by profile', 'Move up when', 'Do not adopt when',
  'Minimum good setup', 'Automate', 'Where to look', 'Operate it', 'Cost levers', 'Sources']
const AREAS = ['runtime', 'topology', 'iac', 'delivery', 'observability', 'incidents', 'data', 'security', 'cost', 'process']
const OWNERS = ['cicd', 'testing', 'release', 'runtime', 'data', 'security', 'observability']

function check(rule: (c: (typeof cards)[number], fail: (n: number, msg: string) => void) => void): string[] {
  const errors: string[] = []
  for (const c of cards) rule(c, (n, msg) => errors.push(`${c.file}:${n}: ${msg}`))
  return errors
}

function field(lines: Line[], name: string): Line | undefined {
  return lines.find((l) => l.text.startsWith(`- **${name}**:`))
}

describe('devops-studio decision cards', () => {
  it('finds the cards', { timeout: 20000 }, () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it('1. starts with "# <ID> · <question>" and the ID is the file name', { timeout: 20000 }, () => {
    expect(check((c, fail) => {
      const m = /^# (\S+) · \S/.exec(c.src.split('\n')[0] ?? '')
      if (!m) fail(1, 'first line is not "# <ID> · <question>"')
      else if (m[1] !== c.file.replace(/\.md$/, '')) fail(1, `ID ${m[1]} differs from the file name`)
    })).toEqual([])
  })

  it('2. has the section headings in order', { timeout: 20000 }, () => {
    expect(check((c, fail) => {
      const found = c.lines.filter((l) => l.text.startsWith('## '))
      const names = found.map((l) => l.text.slice(3).trim())
      if (names.join('|') !== SECTIONS.join('|')) fail(found[0]?.n ?? 1, `headings are [${names.join(', ')}]`)
    })).toEqual([])
  })

  it('3. Area, Owner and Last checked hold allowed values', { timeout: 20000 }, () => {
    expect(check((c, fail) => {
      const value = (name: string, ok: (v: string) => boolean) => {
        const l = field(c.lines, name)
        if (!l) return fail(1, `missing "- **${name}**:"`)
        const v = l.text.slice(`- **${name}**:`.length).trim()
        if (!ok(v)) fail(l.n, `${name} "${v}" is not allowed`)
      }
      value('Area', (v) => AREAS.includes(v))
      value('Owner', (v) => OWNERS.includes(v))
      value('Last checked', (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)))
    })).toEqual([])
  })

  it('4. every DOPnn exists in checklist.md', { timeout: 20000 }, () => {
    const known = new Set(readFileSync(join(studio, 'checklist.md'), 'utf8').match(/DOP\d{2}/g))
    expect(check((c, fail) => {
      for (const l of c.lines) {
        for (const id of l.text.match(/DOP\d{2}/g) ?? []) if (!known.has(id)) fail(l.n, `${id} is not in checklist.md`)
      }
    })).toEqual([])
  })

  it('5. every source link has a "read YYYY-MM-DD" date', { timeout: 20000 }, () => {
    expect(check((c, fail) => {
      let inSources = false
      for (const l of c.lines) {
        if (l.text.startsWith('## ')) inSources = l.text.slice(3).trim() === 'Sources'
        if (inSources && /https?:\/\//.test(l.text) && !/read \d{4}-\d{2}-\d{2}/.test(l.text)) {
          fail(l.n, 'source without "read YYYY-MM-DD"')
        }
      }
    })).toEqual([])
  })

  it('6. links to sibling cards point to existing files', { timeout: 20000 }, () => {
    expect(check((c, fail) => {
      for (const l of c.lines) {
        for (const m of l.text.matchAll(/\(([A-Z]+-[A-Z0-9-]+\.md)(?:#[^)]*)?\)/g)) {
          if (!existsSync(join(cardsDir, m[1] as string))) fail(l.n, `broken link to ${m[1]}`)
        }
      }
    })).toEqual([])
  })

  it('7. the README index lists every card exactly once', { timeout: 20000 }, () => {
    const readme = proseLines(readFileSync(join(cardsDir, 'README.md'), 'utf8'))
    const listed = readme.flatMap((l) => {
      const m = /^\| \[[^\]]+\]\(([^)]+)\)/.exec(l.text)
      return m ? [{ file: m[1] as string, n: l.n }] : []
    })
    const errors: string[] = []
    for (const f of files) {
      const times = listed.filter((e) => e.file === f).length
      if (times !== 1) errors.push(`README.md: ${f} is listed ${times} times`)
    }
    for (const e of listed) if (!files.includes(e.file)) errors.push(`README.md:${e.n}: ${e.file} is not a card`)
    expect(errors).toEqual([])
  })

  it('8. each card is under 260 lines', { timeout: 20000 }, () => {
    expect(check((c, fail) => {
      const total = c.src.split('\n').length
      if (total >= 260) fail(total, `${total} lines`)
    })).toEqual([])
  })
})
