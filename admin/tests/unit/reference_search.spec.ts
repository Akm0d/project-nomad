import assert from 'node:assert/strict'
import test from 'node:test'
import { referenceSearch } from '../../app/utils/reference_search.js'

const env = { NOMAD_REFERENCE_COLLECTION: 'shared', NOMAD_REFERENCE_TOKEN: 'a'.repeat(64) }
const auth = 'Bearer ' + env.NOMAD_REFERENCE_TOKEN
const never = async () => {
  throw new Error('Unexpected search')
}

test('requires a strong secret and a single explicit non-reserved collection', async () => {
  for (const config of [
    {},
    { ...env, NOMAD_REFERENCE_TOKEN: 'weak' },
    { ...env, NOMAD_REFERENCE_COLLECTION: '__nomad_eval__' },
    { ...env, NOMAD_REFERENCE_COLLECTION: ' ' },
  ]) {
    assert.equal((await referenceSearch(config, auth, 'query', never)).status, 404)
  }
  assert.equal((await referenceSearch(env, undefined, 'query', never)).status, 401)
  assert.equal((await referenceSearch(env, 'Bearer ' + 'b'.repeat(64), 'query', never)).status, 401)
})

test('rejects bad input and distinguishes unavailable from no matches', async () => {
  for (const q of [null, {}, '  ', 'x'.repeat(4097)]) {
    assert.equal((await referenceSearch(env, auth, q, never)).status, 400)
  }
  assert.equal((await referenceSearch(env, auth, 'test', never)).status, 503)
  assert.deepEqual((await referenceSearch(env, auth, 'test', async () => [])).body, { results: [] })
})

test('restricts search, removes duplicates, strips paths and limits results', async () => {
  const result = await referenceSearch(env, auth, ' test ', async (query, collection) => {
    assert.equal(query, 'test')
    assert.equal(collection, 'shared')
    return ['a', 'a', 'b', 'c', 'd', 'e', 'f'].map((text) => ({
      text,
      score: 0.8,
      metadata: { source: '/private/docs.zim', other: 'hidden', chunk_index: 0 },
    }))
  })
  assert.deepEqual(
    result.body.results?.map((r) => r.text),
    ['a', 'b', 'c', 'd', 'e']
  )
  assert.equal(result.body.results?.[0].source, 'docs.zim')
  assert.equal(result.body.results?.[0].chunk, 0)
  assert.doesNotMatch(JSON.stringify(result.body), /private|hidden/)
})
