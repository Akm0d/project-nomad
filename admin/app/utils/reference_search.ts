import { timingSafeEqual } from 'node:crypto'
import { sanitizeCollectionName } from '../../constants/kb_collections.js'

type Hit = { text: string; score: number; metadata?: Record<string, unknown> }
type Search = (query: string, collection: string) => Promise<Hit[]>

export async function referenceSearch(
  env: Record<string, string | undefined>,
  authorization: string | undefined,
  input: unknown,
  search: Search
) {
  const key = env.NOMAD_REFERENCE_TOKEN
  const collection = sanitizeCollectionName(env.NOMAD_REFERENCE_COLLECTION)
  if (
    !key ||
    !/^[a-f0-9]{64}$/.test(key) ||
    !collection ||
    collection !== env.NOMAD_REFERENCE_COLLECTION
  ) {
    return { status: 404, body: { error: 'Search disabled' } }
  }
  const expected = Buffer.from('Bearer ' + key)
  const received = Buffer.from(authorization ?? '')
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return { status: 401, body: { error: 'Unauthorized' } }
  }
  const query = typeof input === 'string' ? input.trim() : ''
  if (!query || query.length > 4096) {
    return { status: 400, body: { error: 'Expected a query of 1–4096 characters' } }
  }
  try {
    const hits = await search(query, collection)
    const results = []
    const seen = new Set<string>()
    for (const hit of hits) {
      const m = hit.metadata ?? {}
      const text = hit.text.trim().slice(0, 3000)
      const field = (s: unknown) => (typeof s === 'string' ? s.slice(0, 256) : undefined)
      const source = field(m.source)?.split(/[\\/]/).pop()
      if (!source || !text || seen.has(text) || !Number.isFinite(hit.score)) continue
      seen.add(text)
      results.push({
        text,
        score: hit.score,
        source,
        title: field(m.article_title),
        section: field(m.section_title),
        archive: field(m.archive_title),
        date: field(m.archive_date),
        chunk: typeof m.chunk_index === 'number' ? m.chunk_index : undefined,
      })
      if (results.length === 5) break
    }
    return { status: 200, body: { results } }
  } catch {
    return { status: 503, body: { error: 'Retrieval unavailable' } }
  }
}
