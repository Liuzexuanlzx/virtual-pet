import assert from 'node:assert/strict'
import { resolveChatCompletionsEndpoint, validateRelayBaseUrl } from '../server/ai-relay.mjs'

assert.equal(
  resolveChatCompletionsEndpoint('openai', 'https://api.openai.com/v1'),
  'https://api.openai.com/v1/chat/completions',
)
assert.equal(
  resolveChatCompletionsEndpoint('deepseek', 'https://api.deepseek.com'),
  'https://api.deepseek.com/chat/completions',
)
assert.equal(
  validateRelayBaseUrl('openai', 'https://api.openai.com/v1'),
  'https://api.openai.com/v1/chat/completions',
)
assert.throws(() => validateRelayBaseUrl('deepseek', 'https://evil.example'), /allowlist/)
assert.throws(() => validateRelayBaseUrl('deepseek', 'http://api.deepseek.com'), /HTTPS/)
assert.throws(() => validateRelayBaseUrl('deepseek', 'https://user:pass@api.deepseek.com'), /credentials/)
assert.equal(
  validateRelayBaseUrl('deepseek', 'https://gateway.example/v1', { AI_RELAY_ALLOWED_HOSTS: 'gateway.example' }),
  'https://gateway.example/v1/chat/completions',
)
assert.equal(
  validateRelayBaseUrl('openai', 'http://127.0.0.1:11434/v1', { AI_RELAY_ALLOW_LOCAL: 'true', AI_RELAY_ALLOW_HTTP: 'true' }),
  'http://127.0.0.1:11434/v1/chat/completions',
)
console.log('AI relay allowlist checks passed.')
