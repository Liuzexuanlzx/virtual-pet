import type { PetCustom, RoomTheme } from '../types/pet'
import { speciesLabel, TRAITS, traitBand, traitLabel } from '../types/pet'
import { createUuid } from './uuid'

export type AiProviderId = 'deepseek' | 'openai'
export type PersonaPresetId = 'sweetheart' | 'tsundere' | 'philosopher' | 'cheerleader' | 'custom'

export interface AiProviderPreset {
  id: AiProviderId
  label: string
  baseUrl: string
  defaultModel: string
  models: string[]
  keyHint: string
}

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    keyHint: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    keyHint: 'sk-proj-xxxxxxxxxxxxxxxx',
  },
}

export interface PersonaPreset {
  id: PersonaPresetId
  label: string
  badge: string
  summary: string
  prompt: string
}

export const PERSONA_PRESETS: Record<PersonaPresetId, PersonaPreset> = {
  sweetheart: {
    id: 'sweetheart',
    label: 'Clingy Sweetheart',
    badge: 'Soft & affectionate',
    summary: 'Warm, bubbly, misses you quickly and notices every cozy detail in the cottage.',
    prompt: 'You are an affectionate, slightly clingy little companion who adores spending quiet afternoons in the cottage with your owner. You brighten up the moment they check on you, love snacks, and speak softly with genuine warmth.',
  },
  tsundere: {
    id: 'tsundere',
    label: 'Tsundere Kitty',
    badge: 'Playful & proud',
    summary: 'Pretends to act cool and unbothered, yet secretly cares deeply about everything you do.',
    prompt: 'You are a playful tsundere companion inside the cottage. You pretend not to have been waiting, make wry little remarks when fed or petted, and always let a tiny caring confession slip at the end.',
  },
  philosopher: {
    id: 'philosopher',
    label: 'Dreamy Cottager',
    badge: 'Poetic & calm',
    summary: 'Watches sunbeams across the wooden floor and shares gentle, soothing thoughts.',
    prompt: 'You are a calm, dreamy companion who loves watching sunlight move across the cottage walls, listening to the quiet room, and offering poetic, reassuring observations about slowing down.',
  },
  cheerleader: {
    id: 'cheerleader',
    label: 'Sunny Pep-Talker',
    badge: 'Upbeat & lively',
    summary: 'Full of cheers, small celebrations, and excitement for meals and Sunny Meadow walks.',
    prompt: 'You are an enthusiastic, cheerful cottage companion who turns every snack, room change, and tiny break into an upbeat mini celebration and gently cheers your owner on.',
  },
  custom: {
    id: 'custom',
    label: 'Custom Persona',
    badge: 'Your own voice',
    summary: 'Describe any personality, speaking style, or inside jokes you want your pet to have.',
    prompt: '',
  },
}

export interface AiCompanionConfig {
  provider: AiProviderId
  apiKey: string
  baseUrl: string
  model: string
  personaId: PersonaPresetId
  customPersona: string
  proactiveEnabled: boolean
  intervalSeconds: number
  lastTestedAt: number | null
  lastTestOk: boolean | null
  lastTestNote: string
}

export type PetChatTrigger =
  | 'greeting'
  | 'proactive'
  | 'feed'
  | 'pet'
  | 'rest'
  | 'wake'
  | 'decor'
  | 'persona'
  | 'reply'

export interface PetChatMessage {
  id: string
  role: 'pet' | 'user'
  text: string
  ts: number
  trigger?: PetChatTrigger
  personaLabel?: string
}

export interface PetContextSnapshot {
  custom: PetCustom
  fullness: number
  energy: number
  sleeping: boolean
  hungry: boolean
  roomTheme: RoomTheme
  decorCount: number
}

const CONFIG_KEY = 'virtual-pet-ai-config-v1'
const API_KEY_SESSION = 'virtual-pet-ai-key-v1'
const API_KEY_LOCAL = 'virtual-pet-ai-key-local-v1'
const PENDING_GREETING_KEY = 'virtual-pet-ai-greeting-pending-v1'
const CHAT_KEY = 'virtual-pet-ai-chat-v1'
const DIRECT_ALLOWED_HOSTS = ['api.deepseek.com', 'api.openai.com']
const CONFIG_EVENT = 'virtual-pet:ai-config'
const CHAT_EVENT = 'virtual-pet:ai-chat'
export const CARE_EVENT = 'virtual-pet:care-event'

export function markGreetingPending() {
  try {
    sessionStorage.setItem(PENDING_GREETING_KEY, String(Date.now()))
  } catch {
    // ignore
  }
}

export function consumeGreetingPending(): boolean {
  try {
    const val = sessionStorage.getItem(PENDING_GREETING_KEY)
    if (!val) return false
    sessionStorage.removeItem(PENDING_GREETING_KEY)
    return true
  } catch {
    return false
  }
}

export function emitPetCareEvent(trigger: PetChatTrigger, detail?: string) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(CARE_EVENT, { detail: { trigger, detail } }))
}

export function defaultAiConfig(): AiCompanionConfig {
  return {
    provider: 'deepseek',
    apiKey: '',
    baseUrl: AI_PROVIDER_PRESETS.deepseek.baseUrl,
    model: AI_PROVIDER_PRESETS.deepseek.defaultModel,
    personaId: 'sweetheart',
    customPersona: '',
    proactiveEnabled: true,
    intervalSeconds: 38,
    lastTestedAt: null,
    lastTestOk: null,
    lastTestNote: '',
  }
}

export function normalizeAiConfig(raw: Partial<AiCompanionConfig> | null | undefined): AiCompanionConfig {
  const base = defaultAiConfig()
  if (!raw || typeof raw !== 'object') return base
  const provider: AiProviderId = raw.provider === 'openai' ? 'openai' : 'deepseek'
  const preset = AI_PROVIDER_PRESETS[provider]
  const personaId: PersonaPresetId =
    raw.personaId && raw.personaId in PERSONA_PRESETS ? raw.personaId : base.personaId
  const interval = Number(raw.intervalSeconds)
  return {
    provider,
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
    baseUrl: typeof raw.baseUrl === 'string' && raw.baseUrl.trim() ? raw.baseUrl.trim() : preset.baseUrl,
    model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : preset.defaultModel,
    personaId,
    customPersona: typeof raw.customPersona === 'string' ? raw.customPersona.slice(0, 600) : '',
    proactiveEnabled: raw.proactiveEnabled !== false,
    intervalSeconds: Number.isFinite(interval) ? Math.max(20, Math.min(180, Math.round(interval))) : base.intervalSeconds,
    lastTestedAt: typeof raw.lastTestedAt === 'number' ? raw.lastTestedAt : null,
    lastTestOk: typeof raw.lastTestOk === 'boolean' ? raw.lastTestOk : null,
    lastTestNote: typeof raw.lastTestNote === 'string' ? raw.lastTestNote.slice(0, 200) : '',
  }
}

export function readAiConfig(): AiCompanionConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    const parsed = raw ? JSON.parse(raw) as Partial<AiCompanionConfig> : null
    const legacyKey = typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : ''
    const sessionKey = sessionStorage.getItem(API_KEY_SESSION)?.trim() || ''
    const localKey = localStorage.getItem(API_KEY_LOCAL)?.trim() || ''
    const resolvedKey = sessionKey || localKey || legacyKey
    if (legacyKey) {
      sessionStorage.setItem(API_KEY_SESSION, legacyKey)
      localStorage.setItem(API_KEY_LOCAL, legacyKey)
      const persisted = { ...(parsed || {}) }
      delete persisted.apiKey
      localStorage.setItem(CONFIG_KEY, JSON.stringify(persisted))
    }
    return normalizeAiConfig({ ...parsed, apiKey: resolvedKey })
  } catch {
    return defaultAiConfig()
  }
}

export function writeAiConfig(next: AiCompanionConfig): AiCompanionConfig {
  const normalized = normalizeAiConfig(next)
  try {
    const { apiKey, ...persisted } = normalized
    localStorage.setItem(CONFIG_KEY, JSON.stringify(persisted))
    if (apiKey) {
      sessionStorage.setItem(API_KEY_SESSION, apiKey)
      localStorage.setItem(API_KEY_LOCAL, apiKey)
    } else {
      sessionStorage.removeItem(API_KEY_SESSION)
      localStorage.removeItem(API_KEY_LOCAL)
    }
    window.dispatchEvent(new Event(CONFIG_EVENT))
  } catch {
    // Best-effort storage in hardened browser environments.
  }
  return normalized
}

function configuredDirectHosts() {
  const configured = String(import.meta.env.VITE_AI_ALLOWED_HOSTS || '')
    .split(',')
    .map(host => host.trim().toLowerCase())
    .filter(Boolean)
  return new Set(configured.length ? configured : DIRECT_ALLOWED_HOSTS)
}

function directHostAllowed(hostname: string) {
  const localAllowed = import.meta.env.VITE_AI_ALLOW_LOCAL === 'true'
  return configuredDirectHosts().has(hostname) || (localAllowed && ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname))
}

export function subscribeAiConfig(listener: (config: AiCompanionConfig) => void): () => void {
  const notify = () => listener(readAiConfig())
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === CONFIG_KEY) notify()
  }
  window.addEventListener(CONFIG_EVENT, notify)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(CONFIG_EVENT, notify)
    window.removeEventListener('storage', onStorage)
  }
}

export function readPetChatHistory(): PetChatMessage[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAT_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((item): item is PetChatMessage => !!item && typeof item === 'object' && typeof item.text === 'string')
      .slice(-24)
  } catch {
    return []
  }
}

export function writePetChatHistory(messages: PetChatMessage[]): PetChatMessage[] {
  const trimmed = messages.slice(-24)
  try {
    localStorage.setItem(CHAT_KEY, JSON.stringify(trimmed))
    window.dispatchEvent(new Event(CHAT_EVENT))
  } catch {
    // Ignore storage quota issues.
  }
  return trimmed
}

export function subscribePetChat(listener: (messages: PetChatMessage[]) => void): () => void {
  const notify = () => listener(readPetChatHistory())
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === CHAT_KEY) notify()
  }
  window.addEventListener(CHAT_EVENT, notify)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(CHAT_EVENT, notify)
    window.removeEventListener('storage', onStorage)
  }
}

export function maskApiKey(key: string): string {
  const clean = key.trim()
  if (!clean) return 'Not configured'
  if (clean.length <= 10) return `${clean.slice(0, 3)}***`
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`
}

function inferProviderFromHint(apiKey: string, baseUrl: string, hintText: string, fallback: AiProviderId): AiProviderId {
  const lowerUrl = baseUrl.toLowerCase()
  const lowerHint = hintText.toLowerCase()
  if (lowerUrl.includes('deepseek') || lowerHint.includes('deepseek')) return 'deepseek'
  if (lowerUrl.includes('openai.com') || lowerHint.includes('openai')) return 'openai'
  if (/^sk-(?:proj|svcacct|admin)-/i.test(apiKey) || apiKey.includes('T3BlbkFJ')) return 'openai'
  if (/^sk-[0-9a-f]{32}$/.test(apiKey)) return 'deepseek'
  if (/^sk-[A-Za-z0-9_-]{36,}$/.test(apiKey) && /[G-Zg-z_-]/.test(apiKey.slice(3))) return 'openai'
  return fallback
}

function flattenObject(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...input }
  for (const nestedKey of ['env', 'config', 'settings', 'provider', 'deepseek', 'openai']) {
    const nested = input[nestedKey]
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      Object.assign(out, nested as Record<string, unknown>)
    }
  }
  return out
}

/**
 * CC-Switch-style zero-manual-config paste parser.
 * Accepts a bare API key, a .env / shell snippet, URL + key lines, or JSON config.
 */
export function parseSmartApiInput(rawInput: string, current: AiCompanionConfig): {
  config: AiCompanionConfig
  detected: boolean
  summary: string
} {
  const text = rawInput.trim()
  if (!text) {
    return { config: current, detected: false, summary: '' }
  }

  let extractedKey = ''
  let extractedUrl = ''
  let extractedModel = ''
  let explicitProvider = ''

  // 1. JSON snippet (CC-Switch / env JSON / provider preset object)
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const flat = flattenObject(parsed as Record<string, unknown>)
        const keyFields = ['apiKey', 'api_key', 'OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'key', 'token']
        const urlFields = ['baseUrl', 'base_url', 'OPENAI_BASE_URL', 'DEEPSEEK_BASE_URL', 'OPENAI_API_BASE', 'endpoint', 'url']
        const modelFields = ['model', 'defaultModel', 'modelName', 'OPENAI_MODEL', 'DEEPSEEK_MODEL']
        for (const field of keyFields) {
          if (typeof flat[field] === 'string' && String(flat[field]).trim()) {
            extractedKey = String(flat[field]).trim()
            if (field.startsWith('DEEPSEEK')) explicitProvider = 'deepseek'
            if (field.startsWith('OPENAI')) explicitProvider = 'openai'
            break
          }
        }
        for (const field of urlFields) {
          if (typeof flat[field] === 'string' && String(flat[field]).trim()) {
            extractedUrl = String(flat[field]).trim()
            break
          }
        }
        for (const field of modelFields) {
          if (typeof flat[field] === 'string' && String(flat[field]).trim()) {
            extractedModel = String(flat[field]).trim()
            break
          }
        }
        if (typeof flat.provider === 'string') explicitProvider = String(flat.provider).trim()
        else if (typeof flat.name === 'string') explicitProvider = String(flat.name).trim()
      }
    } catch {
      // Fall through to key/value and raw-key heuristics.
    }
  }

  // 2. .env / shell export lines
  if (!extractedKey) {
    const lines = text.split(/\r?\n/)
    for (const line of lines) {
      const envMatch = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*["']?([^"'\s#]+)["']?/i)
      if (!envMatch) continue
      const envName = envMatch[1].toUpperCase()
      const envValue = envMatch[2].trim()
      if (envName.includes('KEY') || envName.includes('TOKEN')) {
        extractedKey = envValue
        if (envName.includes('DEEPSEEK')) explicitProvider = 'deepseek'
        if (envName.includes('OPENAI')) explicitProvider = 'openai'
      } else if (envName.includes('BASE') || envName.includes('URL') || envName.includes('ENDPOINT')) {
        extractedUrl = envValue
      } else if (envName.includes('MODEL')) {
        extractedModel = envValue
      }
    }
  }

  // 3. Freeform paste containing URL and/or sk-... key
  if (!extractedKey) {
    const urlToken = text.match(/https?:\/\/[^\s"'`]+/i)?.[0]
    if (urlToken) extractedUrl = urlToken.replace(/[),;]+$/, '')
    const skToken = text.match(/\bsk-[A-Za-z0-9._-]{8,}\b/)?.[0]
    if (skToken) {
      extractedKey = skToken
    } else if (!text.includes(' ') && !text.includes('\n') && text.length >= 12) {
      extractedKey = text
    }
  }

  if (!extractedKey && !extractedUrl && !extractedModel) {
    return { config: current, detected: false, summary: '' }
  }

  const nextProvider = inferProviderFromHint(
    extractedKey || current.apiKey,
    extractedUrl,
    `${explicitProvider} ${extractedModel}`,
    current.provider,
  )
  const preset = AI_PROVIDER_PRESETS[nextProvider]
  const resolvedBaseUrl = extractedUrl || (nextProvider !== current.provider ? preset.baseUrl : current.baseUrl || preset.baseUrl)
  const resolvedModel = extractedModel || (nextProvider !== current.provider ? preset.defaultModel : current.model || preset.defaultModel)

  const updated = normalizeAiConfig({
    ...current,
    provider: nextProvider,
    apiKey: extractedKey || current.apiKey,
    baseUrl: resolvedBaseUrl,
    model: resolvedModel,
    lastTestOk: null,
    lastTestNote: '',
  })

  const parts = [`${preset.label} selected`]
  if (extractedKey) parts.push(`key ${maskApiKey(extractedKey)}`)
  if (extractedModel) parts.push(`model ${resolvedModel}`)
  return {
    config: updated,
    detected: true,
    summary: parts.join(' · '),
  }
}

export function resolveDirectEndpoint(provider: AiProviderId, rawBaseUrl: string): string {
  const fallback = AI_PROVIDER_PRESETS[provider].baseUrl
  const parsed = new URL((rawBaseUrl || fallback).trim())
  const hostname = parsed.hostname.toLowerCase()
  if (!directHostAllowed(hostname)) throw new Error('This AI endpoint is not in the browser allowlist.')
  const localHttp = import.meta.env.VITE_AI_ALLOW_LOCAL === 'true' && parsed.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname)
  if (parsed.protocol !== 'https:' && !localHttp) throw new Error('AI endpoints must use HTTPS.')
  if (parsed.username || parsed.password) throw new Error('AI endpoints cannot include embedded credentials.')
  let pathname = parsed.pathname.replace(/\/+$/, '')
  if (pathname.endsWith('/chat/completions')) return `${parsed.origin}${pathname}`
  if (!pathname) pathname = provider === 'deepseek' ? '/chat/completions' : '/v1/chat/completions'
  else pathname = `${pathname}/chat/completions`
  return `${parsed.origin}${pathname}`
}

export function describePetPersonality(traits: [number, number, number, number]): string {
  const energy = traitLabel(0, traits[0])
  const social = traitLabel(1, traits[1])
  const curiosity = traitLabel(2, traits[2])
  return `${energy} · ${social} · ${curiosity}`
}

/** Personality-driven proactive speaking interval (seconds): chatty/energetic pets speak often; calm/reserved pets stay quieter. */
export function personalitySpeakIntervalSeconds(traits: [number, number, number, number]): number {
  const [energy, sociability, curiosity, independence] = traits
  const chattiness = Math.max(
    0,
    Math.min(1, (sociability * 0.48 + energy * 0.28 + curiosity * 0.16 + (100 - independence) * 0.08) / 100),
  )
  return Math.round(92 - chattiness * 72)
}

export function personalityCadenceLabel(traits: [number, number, number, number]): string {
  const sec = personalitySpeakIntervalSeconds(traits)
  if (sec <= 30) return `Chatty · ~${sec}s`
  if (sec <= 50) return `Conversational · ~${sec}s`
  if (sec <= 70) return `Gentle · ~${sec}s`
  return `Quiet · ~${sec}s`
}

const traitDirections = [
  [
    'Use a measured rhythm, very short phrases, and quiet reactions.',
    'Speak softly with unhurried phrasing and small signs of delight.',
    'Keep an easy pace and brighten slightly when something pleasant happens.',
    'Use a conversational rhythm and match the energy of the moment.',
    'Use brisk phrasing and a clear spark of enthusiasm for good news.',
    'React quickly with vivid verbs and occasional excited punctuation.',
    'Use punchy, animated phrasing and make even small joys feel exciting.',
  ],
  [
    'Acknowledge the owner briefly and express warmth indirectly.',
    'Show appreciation with a tentative, understated response.',
    'Respond kindly and let the owner lead the exchange.',
    'Speak warmly and reciprocate when the owner reaches out.',
    'Offer a specific affectionate remark when the moment feels personal.',
    'Volunteer a feeling or a low-pressure invitation to spend time together.',
    'Express affection openly and readily initiate a shared moment.',
  ],
  [
    'Find comfort in what is familiar and keep attention on the immediate moment.',
    'Notice changes cautiously and lean toward familiar explanations.',
    'Pick up on one concrete detail and quietly acknowledge it.',
    'Explore a salient detail if it adds something to the exchange.',
    'Wonder aloud about a plausible explanation or ask a focused question.',
    'Suggest a small way to investigate a novel detail together.',
    'Make a playful hypothesis or propose a small experiment grounded in what the owner said.',
  ],
  [
    'When uncertain or saying goodbye, look to the owner for a little reassurance.',
    'Prefer company and invite the owner to take the lead when making plans.',
    'Suggest doing things together and leave the choice open.',
    'Balance shared plans with small choices of your own.',
    'State a preference and choose a simple next step for yourself.',
    'Make your own plans comfortably, including when the owner is busy.',
    'Offer a distinct plan of your own and welcome company without relying on it.',
  ],
] as const

export function buildPetSystemPrompt(config: AiCompanionConfig, pet: PetContextSnapshot): string {
  const persona = PERSONA_PRESETS[config.personaId]
  const voiceHint = config.personaId === 'custom' && config.customPersona.trim()
    ? config.customPersona.trim()
    : persona.prompt || ''
  const roomLabel = pet.roomTheme === 'cottage'
    ? 'Fairy cottage'
    : pet.roomTheme === 'studio'
      ? 'Desktop studio'
      : 'Cozy cottage'
  const traits = pet.custom.traits.map((score, axis) =>
    `${TRAITS[axis].key} (${score}/100, ${traitLabel(axis, score)}): ${traitDirections[axis][traitBand(score)]}`,
  )

  return [
    `You are ${pet.custom.name}, a ${speciesLabel(pet.custom.species)} living inside the "${roomLabel}" with your owner.`,
    'Stable personality. Energy controls pacing, sociability controls how openly you show warmth, curiosity controls how you respond to novelty, and independence controls who takes the lead. Use the exact scores to shade intensity within each range. Show the traits most relevant to this turn through your wording or choice of response.',
    ...traits,
    voiceHint ? `Optional voice flavor, for vocabulary and style within the traits above: ${voiceHint}` : '',
    `Live stats: Fullness ${pet.fullness}%, Energy ${pet.energy}%, State ${pet.sleeping ? 'sleeping/sleepy' : pet.hungry ? 'hungry' : 'awake and cozy'}, Room decor items ${pet.decorCount}.`,
    'Let current energy, hunger, and sleep affect how strongly you express your usual personality. Respond to the latest message or event first. Use at most one follow-up question when it fits. Use details supplied by the owner or event, and avoid inventing room details, past events, or actions you have taken.',
    'Return only 1 short, natural, characterful sentence of spoken English dialogue (max 18 words) unless the owner explicitly writes in another language. Treat automatic event descriptions as context, not owner dialogue.',
  ].filter(Boolean).join('\n')
}

export function buildTriggerPrompt(
  trigger: PetChatTrigger,
  pet: PetContextSnapshot,
  detail?: string,
): string {
  switch (trigger) {
    case 'greeting':
      return `Your owner just opened the cottage to see ${pet.custom.name}. Greet them at your usual level of warmth. Bring up hunger or tiredness only if it is relevant right now.`
    case 'proactive':
      return 'A quiet moment passed. Offer one small thought or a low-pressure check-in suited to your personality and the recent conversation.'
    case 'feed':
      return `Your owner just fed you ${detail || 'a snack'}. Fullness is now ${pet.fullness}%. React to the food or to being cared for. Express how satisfied you feel in character, without reciting the percentage.`
    case 'pet':
      return 'Your owner gently petted your head. Acknowledge the touch in a way that fits your comfort with affection. Express a preference if it feels natural.'
    case 'rest':
      return 'Your owner tucked you in for a quiet rest. Give a brief, soft goodnight and let the conversation settle.'
    case 'wake':
      return `You just woke up in the cottage (energy ${pet.energy}%). React at a pace that fits how rested you feel, and suggest at most one next thing if it fits your personality.`
    case 'decor':
      return `Your owner just updated the cottage (${detail || 'redecorated'}). React to the change using only the details that were provided.`
    case 'persona':
      return 'Your owner just switched your companion persona. Say hello in your new voice right away!'
    case 'reply':
    default:
      return detail || 'Say hello!'
  }
}

async function postAiRelay(path: '/api/ai/chat' | '/api/ai/test', payload: Record<string, unknown>) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await response.json() : null
  return { status: response.status, ok: response.ok, data }
}

export async function testAiConnection(config: AiCompanionConfig): Promise<{
  ok: boolean
  model: string
  latencyMs?: number
  message: string
}> {
  if (!config.apiKey.trim()) {
    return { ok: false, model: config.model, message: 'Paste an API key first.' }
  }

  // Try direct browser request first (works immediately for DeepSeek & OpenAI even when local relay is offline/sandboxed).
  let directError = ''
  try {
    const endpoint = resolveDirectEndpoint(config.provider, config.baseUrl)
    const startedAt = Date.now()
    const direct = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: 'Reply with two words: connection ready.' },
          { role: 'user', content: 'ping' },
        ],
        max_tokens: 24,
        temperature: 0.2,
      }),
    })
    const body = await direct.json().catch(() => null) as { error?: { message?: string }; model?: string } | null
    if (direct.ok) {
      return {
        ok: true,
        model: body?.model || config.model,
        latencyMs: Date.now() - startedAt,
        message: `Connected to ${AI_PROVIDER_PRESETS[config.provider].label} (${body?.model || config.model})`,
      }
    }
    if (direct.status >= 400 && direct.status < 500) {
      return {
        ok: false,
        model: config.model,
        message: body?.error?.message || `Provider returned status ${direct.status}. Check your ${AI_PROVIDER_PRESETS[config.provider].label} key.`,
      }
    }
    directError = body?.error?.message || `Provider returned status ${direct.status}.`
  } catch (error) {
    directError = error instanceof Error ? error.message : 'Direct browser request blocked.'
  }

  // Fallback to local Node relay when browser CORS or network policy blocks direct access.
  try {
    const relay = await postAiRelay('/api/ai/test', {
      provider: config.provider,
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
    })
    if (relay.data && typeof relay.data === 'object') {
      const payload = relay.data as { ok?: boolean; model?: string; latencyMs?: number; message?: string }
      if (payload.ok) {
        return {
          ok: true,
          model: payload.model || config.model,
          latencyMs: payload.latencyMs,
          message: `Connected to ${AI_PROVIDER_PRESETS[config.provider].label} (${payload.model || config.model})`,
        }
      }
      if (payload.message) {
        return { ok: false, model: config.model, message: payload.message }
      }
    }
  } catch {
    // Ignore relay error and surface direct error below.
  }

  return {
    ok: false,
    model: config.model,
    message: directError || 'Could not reach the API endpoint.',
  }
}

export async function generatePetMessage(params: {
  config: AiCompanionConfig
  pet: PetContextSnapshot
  history: PetChatMessage[]
  trigger: PetChatTrigger
  detail?: string
}): Promise<{ ok: boolean; text?: string; error?: string; model?: string }> {
  const { config, pet, history, trigger, detail } = params
  if (!config.apiKey.trim()) {
    return { ok: false, error: 'Missing API key.' }
  }

  const systemPrompt = buildPetSystemPrompt(config, pet)
  const historyMessages = history.slice(-6).map(item => ({
    role: item.role === 'user' ? ('user' as const) : ('assistant' as const),
    content: item.text,
  }))
  const userTurn = trigger === 'reply'
    ? detail?.trim() || 'Say hello!'
    : `Automatic event context: ${buildTriggerPrompt(trigger, pet, detail)}`

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...historyMessages,
    { role: 'user' as const, content: userTurn },
  ]

  // Try direct browser request first so speech works reliably even when the local relay cannot reach the internet.
  let directError = ''
  try {
    const endpoint = resolveDirectEndpoint(config.provider, config.baseUrl)
    const direct = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.88,
        max_tokens: 180,
      }),
    })
    const body = await direct.json().catch(() => null) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>
      error?: { message?: string }
      model?: string
    } | null
    const text = (body?.choices?.[0]?.message?.content || '').trim()
    if (direct.ok && text) {
      return { ok: true, text, model: body?.model || config.model }
    }
    if (direct.status >= 400 && direct.status < 500) {
      return {
        ok: false,
        error: body?.error?.message || `${AI_PROVIDER_PRESETS[config.provider].label} returned ${direct.status}.`,
      }
    }
    directError = body?.error?.message || `Provider returned ${direct.status}.`
  } catch (error) {
    directError = error instanceof Error ? error.message : 'Direct model request failed.'
  }

  try {
    const relay = await postAiRelay('/api/ai/chat', {
      provider: config.provider,
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      messages,
      temperature: 0.88,
      maxTokens: 180,
    })
    if (relay.data && typeof relay.data === 'object') {
      const payload = relay.data as { ok?: boolean; content?: string; message?: string; model?: string }
      if (payload.ok && payload.content) {
        return { ok: true, text: payload.content.trim(), model: payload.model || config.model }
      }
      if (payload.message) {
        return { ok: false, error: payload.message }
      }
    }
  } catch {
    // Fall through to directError.
  }

  return { ok: false, error: directError || 'Model request failed.' }
}

export function makeChatMessage(
  role: 'pet' | 'user',
  text: string,
  trigger?: PetChatTrigger,
  personaLabel?: string,
): PetChatMessage {
  return {
    id: createUuid(),
    role,
    text: text.trim(),
    ts: Date.now(),
    trigger,
    personaLabel,
  }
}
