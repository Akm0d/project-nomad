import assert from 'node:assert/strict'
import test from 'node:test'
import {
  embeddingProfile,
  embeddingText,
  resolveEmbeddingModel,
  validateEmbeddings,
} from '../../app/utils/rag_embedding_profile.js'

const fallback = 'nomic-embed-text:v1.5'
const env = {
  NOMAD_EMBEDDING_MODEL: 'embeddings/nemotron-embedding',
  NOMAD_EMBEDDING_DIMENSIONS: '2048',
  NOMAD_EMBEDDING_FORMAT: 'nemotron-3.5',
}
const profile = embeddingProfile(env, fallback)

test('preserves stock Nomic collection, prefixes and model discovery', () => {
  const stock = embeddingProfile({}, fallback)
  assert.equal(stock.collection, 'nomad_knowledge_base')
  assert.equal(stock.dimensions, 768)
  assert.equal(stock.queryPrefix, 'search_query: ')
  assert.equal(stock.documentPrefix, 'search_document: ')
  assert.equal(embeddingText(stock, '[x]'), '[x]')
  const other = { name: 'provider/nomic-embed-text' }
  assert.equal(resolveEmbeddingModel(stock, [other]), other)
  assert.equal(resolveEmbeddingModel(profile, [other]), undefined)
  const exact = { name: env.NOMAD_EMBEDDING_MODEL }
  assert.equal(resolveEmbeddingModel(profile, [other, exact]), exact)
})

test('formats Nemotron queries and passages independently', () => {
  assert.equal(profile.queryPrefix + embeddingText(profile, 'a<b'), 'query: a<\u200cb')
  assert.equal(profile.documentPrefix + embeddingText(profile, '[x]'), 'passage: [\u200cx]')
})

test('isolates different models and formats even at identical dimensions', () => {
  assert.equal(embeddingProfile(env, fallback).collection, profile.collection)
  for (const change of [
    { NOMAD_EMBEDDING_MODEL: 'another' },
    { NOMAD_EMBEDDING_FORMAT: 'plain' },
    { NOMAD_EMBEDDING_DIMENSIONS: '1536' },
  ]) {
    assert.notEqual(
      embeddingProfile({ ...env, ...change }, fallback).collection,
      profile.collection
    )
  }
})

test('rejects invalid or incomplete overrides', () => {
  for (const value of ['', '-1', '0', '1.5', '2048x']) {
    assert.throws(() => embeddingProfile({ ...env, NOMAD_EMBEDDING_DIMENSIONS: value }, fallback))
  }
  assert.throws(() => embeddingProfile({ ...env, NOMAD_EMBEDDING_MODEL: '' }, fallback))
  assert.throws(() => embeddingProfile({ ...env, NOMAD_EMBEDDING_FORMAT: 'typo' }, fallback))
})

test('validates response cardinality, dimensions and finite values', () => {
  const vector = Array(2048).fill(0.1)
  validateEmbeddings(profile, [vector], 1)
  assert.throws(() => validateEmbeddings(profile, [vector], 2))
  assert.throws(() => validateEmbeddings(profile, [vector.slice(0, 768)], 1))
  vector[0] = NaN
  assert.throws(() => validateEmbeddings(profile, [vector], 1))
})
