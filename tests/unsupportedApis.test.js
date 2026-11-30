import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, acc)
    else if (/\.(js|mjs|jsx)$/.test(name) && !p.includes('/tests/')) acc.push(p)
  }
  return acc
}

const RISKY = [
  { name: 'structuredClone', re: /\bstructuredClone\s*\(/ },
  { name: 'Object.hasOwn', re: /\bObject\.hasOwn\s*\(/ },
  { name: 'Array.toSorted', re: /\.toSorted\s*\(/ },
  { name: 'Array.toReversed', re: /\.toReversed\s*\(/ },
  { name: 'Array.findLast', re: /\.findLast(?:Index)?\s*\(/ },
  { name: 'String.replaceAll', re: /\.replaceAll\s*\(/ },
  { name: 'RegExp lookbehind', re: /\(\?<[=!]/ },
]

describe('older iOS Safari API surface', () => {
  it('does not use APIs missing from iOS 14/15 in app source', () => {
    const root = new URL('..', import.meta.url).pathname
    const hits = []
    for (const file of walk(root)) {
      const src = readFileSync(file, 'utf8')
      for (const { name, re } of RISKY) {
        if (re.test(src)) hits.push(`${name} in ${file.slice(root.length)}`)
      }
    }
    expect(hits).toEqual([])
  })

  it('declares a browserslist that includes Safari and iOS 14', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    expect(pkg.browserslist.join(' ')).toMatch(/safari\s*>=\s*14/)
    expect(pkg.browserslist.join(' ')).toMatch(/ios\s*>=\s*14/)
  })

  it('wraps the app in an error boundary and installs client error hooks', () => {
    const app = readFileSync(new URL('../pages/_app.js', import.meta.url), 'utf8')
    expect(app).toMatch(/ErrorBoundary/)
    expect(app).toMatch(/installClientErrorHooks/)
    const boundary = readFileSync(new URL('../components/ErrorBoundary.js', import.meta.url), 'utf8')
    expect(boundary).toMatch(/حدث خطأ أثناء تحميل الصفحة/)
    expect(boundary).toMatch(/reportClientError/)
  })
})
