import { describe, expect, it } from 'vitest'
import { sourceURL, pathFor } from './api'

describe('enlaces a las bases', () => {
  it('conserva la firma y añade la página como fragmento', () => {
    const url = new URL(sourceURL('https://example.org/document.pdf?signature=a%2Fb', 3))
    expect(url.searchParams.get('signature')).toBe('a/b')
    expect(url.hash).toBe('#page=3')
  })

  it('resuelve las fuentes locales frente al origen de la API', () => {
    expect(new URL(sourceURL('/api/v1/example')).pathname).toBe('/api/v1/example')
  })

  it('codifica cada segmento de la convocatoria', () => {
    expect(pathFor('primer/id', 'v 1')).toBe('/procedures/primer%2Fid/versions/v%201')
  })
})
