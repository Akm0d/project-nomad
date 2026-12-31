// Exercise real retrieval against a capture-only provider. No request reaches the live chat model.
import { relay } from './relay.mjs'
import { once } from 'node:events'
import http from 'node:http'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const [query, expectedSource, expectedExcerpt] = process.argv.slice(2)
if (!query || !expectedSource || !expectedExcerpt || query.includes(expectedExcerpt)) {
  throw Error('Supply a question, expected filename and a distinct excerpt from the shared fixture')
}
const token = readFileSync('/run/secrets/reference_token', 'utf8').trim()
const provider = http.createServer(async (req, res) => {
  let b = ''
  for await (const part of req) b += part
  const content = JSON.parse(b).messages.at(-1).content
  const ok = content.split('\n').some((line) => {
    try {
      const item = JSON.parse(line)
      return item.source === expectedSource && item.text.includes(expectedExcerpt)
    } catch {
      return false
    }
  })
  res.writeHead(ok ? 200 : 422).end()
})
provider.listen(0, '127.0.0.1')
await once(provider, 'listening')
const gateway = relay({ token, upstreamPort: provider.address().port })
gateway.listen(0, '127.0.0.1')
await once(gateway, 'listening')
try {
  const result = await fetch(
    'http://127.0.0.1:' + gateway.address().port + '/v1/chat/completions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ model: 'fixture', messages: [{ role: 'user', content: query }] }),
    }
  )
  assert.equal(
    result.status,
    200,
    'Missing expected source or passage. Leave the existing provider unchanged.'
  )
  console.log('PASS: expected source and excerpt reached the captured request.')
} finally {
  gateway.close()
  provider.close()
}
