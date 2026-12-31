import { randomBytes } from 'node:crypto'
export function traceSearch({ start, status, sources, bytes, parent }) {
  const end = Date.now()
  console.info(
    JSON.stringify({ event: 'nomad.search', status, elapsed_ms: end - start, bytes, sources })
  )
  const port = process.env.OTLP_HTTP_PORT
  if (!port || !/^\d{1,5}$/.test(port)) return
  const match = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/.exec(parent || '')
  const string = (key, stringValue) => ({ key, value: { stringValue } })
  const int = (key, n) => ({ key, value: { intValue: String(n) } })
  const span = {
    traceId: match?.[1] || randomBytes(16).toString('hex'),
    parentSpanId: match?.[2],
    spanId: randomBytes(8).toString('hex'),
    name: 'nomad.search',
    kind: 3,
    startTimeUnixNano: String(start) + '000000',
    endTimeUnixNano: String(end) + '000000',
    attributes: [
      string('openinference.span.kind', 'RETRIEVER'),
      string('retrieval.outcome', status),
      int('retrieval.count', sources.length),
      int('retrieval.bytes', bytes),
      ...sources.flatMap(({ id, score }, i) => [
        string('retrieval.documents.' + i + '.document.id', id),
        { key: 'retrieval.documents.' + i + '.document.score', value: { doubleValue: score } },
      ]),
    ],
    status: { code: ['hit', 'miss'].includes(status) ? 1 : 2 },
  }
  const resource = {
    attributes: [
      string('service.name', 'nomad-retrieval'),
      string('openinference.project.name', process.env.PHOENIX_PROJECT || 'Bifrost'),
    ],
  }
  void fetch('http://127.0.0.1:' + port + '/v1/traces', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(1000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      resourceSpans: [{ resource, scopeSpans: [{ scope: { name: 'nomad' }, spans: [span] }] }],
    }),
  })
    .then(async (r) => {
      await r.body?.cancel()
      if (!r.ok) throw Error()
    })
    .catch(() => console.warn('Retrieval telemetry unavailable'))
}
