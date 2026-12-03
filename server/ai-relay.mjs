const DEFAULT_TIMEOUT_MS = 28_000
const MAX_BODY_BYTES = 128_000
const MAX_MESSAGES = 20

const PROVIDER_DEFAULTS = {
  deepseek: {
    baseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
  },
}

/**
 * Normalize an OpenAI-compatible or DeepSeek endpoint like CC-Switch does:
 * strip trailing slashes, collapse accidental double `/v1/v1` segments,
 * and append `/chat/completions` (preserving DeepSeek root `/chat/completions`
 * or OpenAI `/v1/chat/completions` conventions).
 */
export function resolveChatCompletionsEndpoint(provider, rawBaseUrl) {
  const fallback = (PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.deepseek).baseUrl
  const candidate = String(rawBaseUrl || fallback).trim()
  let parsed
  try {
    parsed = new URL(candidate)
  } catch {
    throw new Error('Base URL must be a valid http:// or https:// URL.')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Base URL protocol must be http:// or https://.')
  }

  let pathname = parsed.pathname.replace(/\/+$/, '')
  if (pathname.endsWith('/chat/completions')) {
    return `${parsed.origin}${pathname}`
  }
  if (!pathname) {
    pathname = provider === 'deepseek' ? '/chat/completions' : '/v1/chat/completions'
    return `${parsed.origin}${pathname}`
  }
  return `${parsed.origin}${pathname}/chat/completions`
}

function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let done = false
    request.on('data', chunk => {
      if (done) return
      total += chunk.length
      if (total > maxBytes) {
        done = true
        reject(Object.assign(new Error('Request payload too large.'), { statusCode: 413, code: 'payload-too-large' }))
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      if (done) return
      done = true
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim()
        resolve(text ? JSON.parse(text) : {})
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON.'), { statusCode: 400, code: 'invalid-json' }))
      }
    })
    request.on('error', error => {
      if (done) return
      done = true
      reject(error)
    })
  })
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(payload))
}

function sanitizeMessages(rawMessages) {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    throw Object.assign(new Error('At least one chat message is required.'), { statusCode: 400, code: 'missing-messages' })
  }
  const normalized = []
  for (const entry of rawMessages.slice(-MAX_MESSAGES)) {
    if (!entry || typeof entry !== 'object') continue
    const role = entry.role === 'system' || entry.role === 'assistant' ? entry.role : 'user'
    const content = String(entry.content || '').trim().slice(0, 6000)
    if (!content) continue
    normalized.push({ role, content })
  }
  if (normalized.length === 0) {
    throw Object.assign(new Error('Chat messages cannot be empty.'), { statusCode: 400, code: 'empty-messages' })
  }
  return normalized
}

async function callUpstreamCompletion({ provider, apiKey, baseUrl, model, messages, temperature, maxTokens }) {
  const endpoint = resolveChatCompletionsEndpoint(provider, baseUrl)
  const resolvedModel = String(model || (PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.deepseek).defaultModel).trim()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS)
  const startedAt = Date.now()
  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: resolvedModel,
        messages,
        temperature: Number.isFinite(Number(temperature)) ? Math.max(0, Math.min(1.5, Number(temperature))) : 0.85,
        max_tokens: Number.isFinite(Number(maxTokens)) ? Math.max(16, Math.min(1024, Math.round(Number(maxTokens)))) : 220,
        stream: false,
      }),
      signal: controller.signal,
    })

    const rawText = await upstream.text()
    let data = null
    try {
      data = rawText ? JSON.parse(rawText) : null
    } catch {
      data = null
    }

    if (!upstream.ok) {
      const upstreamMessage = data?.error?.message || data?.message || rawText.slice(0, 240) || `Upstream returned ${upstream.status}`
      return {
        ok: false,
        statusCode: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502,
        code: data?.error?.code || `upstream-${upstream.status}`,
        message: upstreamMessage,
        endpoint,
        model: resolvedModel,
        latencyMs: Date.now() - startedAt,
      }
    }

    const choice = Array.isArray(data?.choices) ? data.choices[0] : null
    const rawContent = choice?.message?.content
    const content = typeof rawContent === 'string'
      ? rawContent.trim()
      : Array.isArray(rawContent)
        ? rawContent.map(part => (typeof part?.text === 'string' ? part.text : '')).join('').trim()
        : ''

    if (!content) {
      return {
        ok: false,
        statusCode: 502,
        code: 'empty-upstream-reply',
        message: 'Provider returned an empty response.',
        endpoint,
        model: resolvedModel,
        latencyMs: Date.now() - startedAt,
      }
    }

    return {
      ok: true,
      statusCode: 200,
      content,
      model: String(data?.model || resolvedModel),
      provider,
      endpoint,
      usage: data?.usage || null,
      latencyMs: Date.now() - startedAt,
    }
  } catch (error) {
    const timedOut = error?.name === 'AbortError'
    return {
      ok: false,
      statusCode: timedOut ? 504 : 502,
      code: timedOut ? 'upstream-timeout' : 'upstream-unreachable',
      message: timedOut ? 'Upstream model request timed out.' : (error?.message || 'Could not reach the model provider.'),
      endpoint,
      model: resolvedModel,
      latencyMs: Date.now() - startedAt,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function handleAiHttp(request, response, pathname) {
  if (!pathname.startsWith('/api/ai/')) return false

  if (request.method === 'GET' && pathname === '/api/ai/providers') {
    sendJson(response, 200, {
      ok: true,
      providers: [
        { id: 'deepseek', label: 'DeepSeek', baseUrl: PROVIDER_DEFAULTS.deepseek.baseUrl, models: ['deepseek-chat', 'deepseek-reasoner'] },
        { id: 'openai', label: 'OpenAI', baseUrl: PROVIDER_DEFAULTS.openai.baseUrl, models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'] },
      ],
    })
    return true
  }

  if (request.method !== 'POST') {
    sendJson(response, 405, { ok: false, code: 'method-not-allowed', message: 'Use POST for AI relay endpoints.' })
    return true
  }

  if (pathname !== '/api/ai/chat' && pathname !== '/api/ai/test') {
    return false
  }

  try {
    const body = await readJsonBody(request)
    const provider = body?.provider === 'openai' ? 'openai' : 'deepseek'
    const apiKey = String(body?.apiKey || '').trim()
    if (!apiKey || apiKey.length < 6) {
      sendJson(response, 400, { ok: false, code: 'missing-api-key', message: 'Paste a valid API key first.' })
      return true
    }

    const baseUrl = body?.baseUrl ? String(body.baseUrl).trim() : PROVIDER_DEFAULTS[provider].baseUrl
    const model = body?.model ? String(body.model).trim() : PROVIDER_DEFAULTS[provider].defaultModel

    if (pathname === '/api/ai/test') {
      const result = await callUpstreamCompletion({
        provider,
        apiKey,
        baseUrl,
        model,
        temperature: 0.2,
        maxTokens: 24,
        messages: [
          { role: 'system', content: 'Reply with two words: connection ready.' },
          { role: 'user', content: 'ping' },
        ],
      })
      sendJson(response, result.statusCode, result)
      return true
    }

    const messages = sanitizeMessages(body?.messages)
    const result = await callUpstreamCompletion({
      provider,
      apiKey,
      baseUrl,
      model,
      messages,
      temperature: body?.temperature,
      maxTokens: body?.maxTokens,
    })
    sendJson(response, result.statusCode, result)
    return true
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 400
    sendJson(response, statusCode, {
      ok: false,
      code: error?.code || 'ai-relay-error',
      message: error?.message || 'Could not process AI request.',
    })
    return true
  }
}
