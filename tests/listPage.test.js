/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

vi.mock('next/head', () => ({ default: ({ children }) => children }))
vi.mock('next/router', () => ({
  useRouter: () => ({ isReady: true, query: {}, push: vi.fn(), replace: vi.fn(), pathname: '/list' }),
}))
vi.mock('@/components/Nav', () => ({ default: () => createElement('nav', null, 'nav') }))
vi.mock('@/components/Spinner', () => ({ default: () => createElement('div', null, 'loading') }))
vi.mock('@/lib/useLive', () => ({ useLive: () => {} }))
vi.mock('@/lib/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'u_spec', username: 'spec', name: 'أخصائية', role: 'specialist' },
    loading: false,
  }),
}))
vi.mock('@/lib/useDepartments', () => ({
  useDepartments: () => ({
    departments: [{ id: 'nicu', name: 'حضانة', rooms: ['1'] }],
    byId: { nicu: { id: 'nicu', name: 'حضانة', rooms: ['1'] } },
  }),
}))
vi.mock('@/components/LangProvider', () => ({
  useLang: () => ({ dir: 'rtl', lang: 'ar', t: (k) => k }),
  LangProvider: ({ children }) => children,
}))

const ORDER = {
  id: 'ord_1',
  department: 'nicu',
  room: '1',
  bed: 2,
  patientName: 'سارة الاختبار',
  personType: 'patient',
  day: 'sun',
  mealDate: '2026-11-30',
  mealTime: 'breakfast',
  mealType: 'main',
  mainMeal: 'وجبة عادية',
  options: [],
  createdBy: 'spec',
  createdByName: 'أخصائية',
  createdAt: '2026-11-30T08:00:00Z',
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

function walkJs(dir, acc = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.next' || ent.name === 'tests') continue
    const p = join(dir, ent.name)
    if (ent.isDirectory()) walkJs(p, acc)
    else if (ent.name.endsWith('.js')) acc.push(p)
  }
  return acc
}

function stripCommentsAndStrings(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/(['"`])(?:\\.|(?!\1)[\s\S])*\1/g, '""')
}

function exportedNames(constantsSrc) {
  const names = []
  const re = /export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g
  let m
  while ((m = re.exec(constantsSrc))) names.push(m[1])
  return names
}

function importedBindings(src) {
  const names = new Set()
  const re = /(?:import|export)\s+(?:([A-Za-z_$][\w$]*)\s*,?\s*)?(?:\{([^}]+)\})?\s*from\s*["'][^"']+["']/g
  let m
  while ((m = re.exec(src))) {
    if (m[1]) names.add(m[1])
    if (m[2]) {
      for (const part of m[2].split(',')) {
        const token = part.trim()
        if (!token) continue
        const [orig, alias] = token.split(/\s+as\s+/)
        names.add((alias || orig).trim())
      }
    }
  }
  return names
}

describe('pages/list', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('imports and renders the log page, including meal-time labels from MEAL_TIME_BY_ID', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const u = String(url)
      if (u.includes('/api/staff')) return { ok: true, json: async () => ({ users: [] }) }
      if (u.includes('/api/orders')) return { ok: true, json: async () => ({ orders: [ORDER] }) }
      return { ok: true, json: async () => ({}) }
    })
    const { default: List } = await import('@/pages/list')
    expect(typeof List).toBe('function')
    const el = document.createElement('div')
    document.body.appendChild(el)
    const root = createRoot(el)
    root.render(createElement(List))
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 25))
      if ((el.textContent || '').includes('فطور')) break
    }
    const text = el.textContent || ''
    expect(text, text.slice(0, 800)).toContain('سارة الاختبار')
    expect(text, text.slice(0, 800)).toContain('فطور')
    root.unmount()
  })

  it('imports every lib/constants name that pages, components, and lib use', () => {
    const constantsSrc = readFileSync(join(ROOT, 'lib/constants.js'), 'utf8')
    const names = exportedNames(constantsSrc)
    expect(names).toContain('MEAL_TIME_BY_ID')
    const files = [
      ...walkJs(join(ROOT, 'pages')),
      ...walkJs(join(ROOT, 'components')),
      ...walkJs(join(ROOT, 'lib')),
    ].filter((p) => !p.endsWith('/lib/constants.js'))
    const missing = []
    for (const file of files) {
      const src = readFileSync(file, 'utf8')
      const body = stripCommentsAndStrings(src)
      const imported = importedBindings(src)
      for (const name of names) {
        const used = new RegExp(`\\b${name}\\b`).test(body)
        if (used && !imported.has(name)) missing.push(`${file.replace(ROOT + '/', '')}: ${name}`)
      }
    }
    expect(missing, missing.join('\n')).toEqual([])
  })
})
