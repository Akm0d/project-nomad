import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { relay } from './relay.mjs'
import { traceSearch } from './trace.mjs'

async function listen(t, server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  return server.address().port
}
async function fixture(t, mode) {
  const log = { search: [], events: [], requests: [] }
  const searchPort = await listen(
    t,
    http.createServer(async (req, res) => {
      let b = ''
      for await (const part of req) b += part
      log.search.push([req.url, req.headers.authorization, JSON.parse(b)])
      if (mode === 'timeout') return
      if (mode === 'error') return res.writeHead(503).end()
      const hit = { source: 'manual.zim', text: 'A sample passage', chunk: 0, score: 0.8 }
      res.end(
        JSON.stringify({
          results: mode === 'empty' ? [] : [hit, hit, { ...hit, text: '🪴'.repeat(1000) }],
        })
      )
    })
  )
  const upstreamPort = await listen(
    t,
    http.createServer(async (req, res) => {
      let b = ''
      for await (const part of req) b += part
      log.requests.push([req.url, req.headers.authorization, b && JSON.parse(b)])
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.write('data: ok\n\n')
      res.end('data: [DONE]\n\n')
    })
  )
  const port = await listen(
    t,
    relay({
      token: 'test',
      searchPort,
      upstreamPort,
      timeout: mode === 'timeout' ? 40 : 2000,
      observe: (e) => log.events.push(e),
    })
  )
  const send = async (body, path = '/v1/chat/completions') =>
    fetch('http://127.0.0.1:' + port + path, {
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
      headers: { Authorization: 'Bearer chat', 'Content-Type': 'application/json' },
    })
  return { log, send }
}
const chat = {
  stream: true,
  messages: [
    { role: 'system', content: 'system' },
    { role: 'user', content: 'question' },
  ],
}
test('searches once, separates secrets, caps context and preserves SSE', async (t) => {
  const { log, send } = await fixture(t)
  assert.equal(await (await send(chat)).text(), 'data: ok\n\ndata: [DONE]\n\n')
  assert.deepEqual(log.search, [['/api/rag/search', 'Bearer test', { query: 'question' }]])
  const [, auth, body] = log.requests[0]
  assert.equal(auth, 'Bearer chat')
  assert.deepEqual(body.messages[0], chat.messages[0])
  assert.match(body.messages[1].content, /manual.zim/)
  assert.equal(log.events[0].sources.length, 2)
  assert.ok(log.events[0].bytes <= 2000)
  await send(body)
  assert.equal(log.search.length, 1)
})
for (const mode of ['empty', 'timeout', 'error'])
  test('preserves original request on ' + mode, async (t) => {
    const { log, send } = await fixture(t, mode)
    await send(chat)
    assert.deepEqual(log.requests[0][2], chat)
    assert.equal(
      log.events[0].status,
      { empty: 'miss', timeout: 'timeout', error: 'unavailable' }[mode]
    )
  })
test('avoids recursion and skips continuation turns', async (t) => {
  const { log, send } = await fixture(t)
  await send({ messages: [...chat.messages, { role: 'tool', content: 'output' }] })
  await send({ input: [{ type: 'function_call_output', output: 'output' }] }, '/v1/responses')
  await send(undefined, '/v1/models')
  assert.equal((await send({ input: 'x' }, '/v1/embeddings')).status, 404)
  assert.equal(log.search.length, 0)
  assert.equal(log.requests.length, 3)
})
test('supports Responses and mixed input without sending image data to search', async (t) => {
  const { log, send } = await fixture(t)
  await send({ input: 'question' }, '/v1/responses')
  assert.match(log.requests[0][2].input, /manual.zim/)
  const content = [
    { type: 'text', text: 'hello' },
    { type: 'image_url', image_url: { url: 'data:image' } },
  ]
  await send({ messages: [{ role: 'user', content }] })
  assert.deepEqual(log.search[1][2], { query: 'hello' })
  assert.deepEqual(log.requests[1][2].messages[0].content.slice(0, 2), content)
})
test('OTLP receiver sees the trace parent and score', { timeout: 2000 }, async (t) => {
  const receiver = http.createServer()
  process.env.OTLP_HTTP_PORT = String(await listen(t, receiver))
  t.after(() => {
    delete process.env.OTLP_HTTP_PORT
  })
  const next = once(receiver, 'request')
  traceSearch({
    start: Date.now(),
    status: 'hit',
    sources: [{ id: 'sample', score: 0.9 }],
    bytes: 42,
    parent: '00-' + 'a'.repeat(32) + '-' + 'b'.repeat(16) + '-01',
  })
  const [req, res] = await next
  let data = ''
  for await (const part of req) data += part
  res.end('{}')
  const span = JSON.parse(data).resourceSpans[0].scopeSpans[0].spans[0]
  assert.equal(span.parentSpanId, 'b'.repeat(16))
  assert.equal(span.attributes.at(-1).value.doubleValue, 0.9)
})
