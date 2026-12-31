import { createHash } from 'node:crypto'

export function embeddingProfile(env: Record<string, string | undefined>, defaultModel: string) {
  const model = env.NOMAD_EMBEDDING_MODEL?.trim()
  const size = env.NOMAD_EMBEDDING_DIMENSIONS
  const format = env.NOMAD_EMBEDDING_FORMAT ?? 'plain'
  if (!model) {
    if (size !== undefined || env.NOMAD_EMBEDDING_FORMAT !== undefined) {
      throw new Error('Set NOMAD_EMBEDDING_MODEL when overriding embedding settings')
    }
    return {
      custom: false,
      model: defaultModel,
      dimensions: 768,
      collection: 'nomad_knowledge_base',
      documentPrefix: 'search_document: ',
      queryPrefix: 'search_query: ',
      format: 'nomic',
    }
  }

  if (!size || !/^[1-9]\d*$/.test(size) || !Number.isSafeInteger(Number(size))) {
    throw new Error('Set NOMAD_EMBEDDING_DIMENSIONS to a positive integer')
  }
  if (!['plain', 'nemotron-3.5', 'nomic'].includes(format)) {
    throw new Error('NOMAD_EMBEDDING_FORMAT must be plain, nemotron-3.5 or nomic')
  }
  const dimensions = Number(size)
  const id = createHash('sha256')
    .update(JSON.stringify([model, dimensions, format]))
    .digest('hex')
    .slice(0, 20)
  return {
    custom: true,
    model,
    dimensions,
    collection: 'nomad_knowledge_base_' + id,
    documentPrefix:
      format === 'nemotron-3.5' ? 'passage: ' : format === 'nomic' ? 'search_document: ' : '',
    queryPrefix: format === 'nemotron-3.5' ? 'query: ' : format === 'nomic' ? 'search_query: ' : '',
    format,
  }
}

type Profile = ReturnType<typeof embeddingProfile>

export function resolveEmbeddingModel<T extends { name: string }>(profile: Profile, models: T[]) {
  const exact = models.find((model) => model.name === profile.model)
  if (exact || profile.custom) return exact
  return models.find((model) => model.name.toLowerCase().includes('nomic-embed-text'))
}

// Match the text-only mark_user_text macro in NVIDIA's Nemotron 3.5 Embed template.
export function embeddingText(profile: Profile, text: string) {
  return profile.format === 'nemotron-3.5' ? text.replace(/[\[<]/g, '$&\u200c') : text
}

export function validateEmbeddings(profile: Profile, vectors: number[][], count: number) {
  if (
    vectors.length !== count ||
    vectors.some((v) => v.length !== profile.dimensions || !v.every(Number.isFinite))
  ) {
    throw new Error(
      `Expected ${count} finite ${profile.dimensions}-dimensional vectors from ${profile.model}`
    )
  }
}
