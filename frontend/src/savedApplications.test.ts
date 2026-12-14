import { afterEach, expect, it, vi } from 'vitest'
import { analyzedPdfPaths, forgetAnalyzedPdf, pathFor, saveAnalyzedPdf, uploadAccess } from './api'
import { forgetApplication, saveApplication, savedApplications } from './savedApplications'

afterEach(() => vi.unstubAllGlobals())

it('preserves independent sessions and upgrades the previous single session', () => {
  const storage: Record<string, string | ((key: string, value?: string) => unknown)> = {
    getItem: key => storage[key] ?? null,
    setItem: (key, value) => { storage[key] = value! },
    removeItem: key => { delete storage[key] },
    'postula.session': JSON.stringify({ id: 'legacy', token: 'legacy-access' }),
  }
  vi.stubGlobal('localStorage', storage)

  saveApplication({ id: 'new', token: 'new-access', title: 'Otra beca', savedAt: 1 })
  expect(savedApplications().map(entry => entry.id)).toEqual(['new', 'legacy'])

  saveApplication({ id: 'legacy', token: 'legacy-access', title: 'Primera beca' })
  expect(storage['postula.session']).toBeUndefined()
  expect(savedApplications()).toHaveLength(2)

  forgetApplication('new')
  expect(savedApplications()).toEqual([{ id: 'legacy', token: 'legacy-access', title: 'Primera beca' }])
})

it('keeps a separate entry for each analyzed PDF before starting an application', () => {
  const storage: Record<string, string> = {}
  vi.stubGlobal('localStorage', Object.assign(storage, {
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, value: string) => { storage[key] = value },
    removeItem: (key: string) => { delete storage[key] },
  }))
  const first = pathFor('first-pdf', 'v1')
  const second = pathFor('second-pdf', 'v1')
  saveAnalyzedPdf(first, 'first-access')
  saveAnalyzedPdf(second, 'second-access')
  expect(analyzedPdfPaths()).toEqual([second, first])
  expect(savedApplications()).toEqual([])
  forgetAnalyzedPdf(first)
  expect(uploadAccess(second)).toBe('second-access')
})
