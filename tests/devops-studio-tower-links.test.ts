import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { parse } from 'yaml'

const studio = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'devops-studio')
const towerFile = 'devops-studio.tower.yaml'

// Walks the example and returns its files as '/'-separated paths relative to it.
// towers/ holds other towers, and the tower file cannot link itself.
function listFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    const rel = relative(studio, full).split(sep).join('/')
    if (entry.isDirectory()) {
      if (rel !== 'towers') out.push(...listFiles(full))
    } else if (!rel.endsWith('.d.mts') && rel !== towerFile) {
      out.push(rel)
    }
  }
  return out
}

interface Tower {
  layers: { nodes: { files?: string[] }[] }[]
  prompts: Record<string, { file: string }>
}

const tower = parse(readFileSync(join(studio, towerFile), 'utf8')) as Tower
const linked = [
  ...tower.layers.flatMap((layer) => layer.nodes.flatMap((node) => node.files ?? [])),
  ...Object.values(tower.prompts).map((prompt) => prompt.file),
]

describe('devops-studio tower links', () => {
  it('links every file of the example from a node', { timeout: 20000 }, () => {
    const linkedSet = new Set(linked)
    const unlinked = listFiles(studio).filter((f) => !linkedSet.has(f))
    expect(unlinked).toEqual([])
  })

  it('links only files that exist', { timeout: 20000 }, () => {
    const missing = linked.filter((f) => !existsSync(join(studio, f)))
    expect(missing).toEqual([])
  })
})
