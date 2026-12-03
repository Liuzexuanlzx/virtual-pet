import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Check, ClipboardPaste, Cpu, KeyRound, LoaderCircle, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Switch } from '@/components/ui/switch'
import {
  AI_PROVIDER_PRESETS,
  maskApiKey,
  parseSmartApiInput,
  readAiConfig,
  subscribeAiConfig,
  testAiConnection,
  writeAiConfig,
  type AiCompanionConfig,
  type AiProviderId,
} from '@/lib/aiProvider'

export default function AiSwitchCard({
  compact = false,
  onConfigured,
  onNavigateCustomize,
}: {
  compact?: boolean
  onConfigured?: (config: AiCompanionConfig) => void
  onNavigateCustomize?: () => void
}) {
  const [config, setConfig] = useState<AiCompanionConfig>(readAiConfig)
  const [pasteBox, setPasteBox] = useState('')
  const [testing, setTesting] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)

  useEffect(() => subscribeAiConfig(setConfig), [])

  const save = (next: AiCompanionConfig, notify = true) => {
    const saved = writeAiConfig(next)
    setConfig(saved)
    if (notify) onConfigured?.(saved)
    return saved
  }

  const switchProvider = (provider: AiProviderId) => {
    const preset = AI_PROVIDER_PRESETS[provider]
    const next = save({
      ...config,
      provider,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
      lastTestOk: null,
      lastTestNote: '',
    })
    toast.success(`Switched preset to ${preset.label}.`)
    return next
  }

  const runTest = async (targetConfig: AiCompanionConfig) => {
    if (!targetConfig.apiKey.trim()) {
      toast.error('Paste a DeepSeek or OpenAI API key first.')
      return
    }
    setTesting(true)
    const result = await testAiConnection(targetConfig)
    setTesting(false)
    const updated = save({
      ...targetConfig,
      lastTestedAt: Date.now(),
      lastTestOk: result.ok,
      lastTestNote: result.latencyMs ? `${result.message} · ${result.latencyMs}ms` : result.message,
    }, false)
    setConfig(updated)
    if (result.ok) {
      toast.success(result.message)
      onConfigured?.(updated)
    } else {
      toast.error(result.message)
    }
  }

  const applyPaste = (raw: string, autoVerify = false) => {
    setPasteBox(raw)
    if (!raw.trim()) return
    const parsed = parseSmartApiInput(raw, config)
    if (!parsed.detected) return
    const saved = save(parsed.config, true)
    setPasteBox('')
    toast.success(`Auto-configured: ${parsed.summary}`)
    if (autoVerify && saved.apiKey) {
      void runTest(saved)
    }
  }

  const clearKey = () => {
    save({
      ...config,
      apiKey: '',
      lastTestedAt: null,
      lastTestOk: null,
      lastTestNote: '',
    }, false)
    toast('API key cleared from this browser.')
  }

  const currentPreset = AI_PROVIDER_PRESETS[config.provider]

  return (
    <section
      className={compact ? 'space-y-5' : 'neu-card p-6 md:p-7'}
      aria-labelledby="ai-switch-title"
      data-testid="ai-switch-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="ui-gradient-cta grid h-11 w-11 shrink-0 place-items-center rounded-2xl">
            <Cpu size={19} />
          </span>
          <div>
            <p className="kicker">CC-Switch Style AI Bridge</p>
            <h2 id="ai-switch-title" className="mt-1 text-[21px] font-semibold tracking-tight text-foreground">
              DeepSeek &amp; OpenAI one-paste setup
            </h2>
            <p className="mt-1 max-w-[640px] text-[12px] leading-relaxed text-muted-foreground">
              Paste your API key, `.env` line, or CC-Switch JSON snippet below. Endpoint, model and saved status update automatically so your companion can message you in the cottage.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold ${
              config.apiKey
                ? config.lastTestOk === false
                  ? 'bg-[#fee2e2] text-[#b91c1c]'
                  : 'bg-[#e6f7f8] text-[#0f766e]'
                : 'neu-inset text-muted-foreground'
            }`}
            data-testid="ai-connection-badge"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                config.apiKey
                  ? config.lastTestOk === false
                    ? 'bg-[#ef4444]'
                    : 'bg-[#14b8a6]'
                  : 'bg-[#94a3b8]'
              }`}
            />
            {config.apiKey ? `${currentPreset.label} · ${maskApiKey(config.apiKey)}` : 'Not connected'}
          </span>
        </div>
      </div>

      {/* CC-Switch quick provider tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="neu-inset inline-flex items-center gap-1.5 rounded-full p-1.5" role="group" aria-label="AI provider preset">
          {(['deepseek', 'openai'] as const).map(id => {
            const preset = AI_PROVIDER_PRESETS[id]
            const active = config.provider === id
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                data-testid={`ai-provider-${id}`}
                onClick={() => switchProvider(id)}
                className={`rounded-full px-4 py-1.5 text-[12px] font-semibold transition-all ${
                  active
                    ? 'ui-gradient-cta'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!config.apiKey || testing}
            onClick={() => void runTest(config)}
            className="neu-btn-primary h-9 px-4 text-[11.5px]"
            data-testid="ai-test-button"
          >
            {testing ? <LoaderCircle size={13} className="animate-spin" /> : <Check size={13} />}
            {testing ? 'Testing...' : 'Test connection'}
          </button>
          {config.apiKey && (
            <button
              type="button"
              onClick={clearKey}
              className="neu-btn-ghost h-9 px-3.5 text-[11.5px] text-rose-600"
              aria-label="Clear saved API key"
            >
              <Trash2 size={13} /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Single-paste zero-manual-config field */}
      <div className="neu-inset rounded-[20px] p-4">
        <label className="block">
          <span className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-foreground">
            <span className="flex items-center gap-1.5">
              <ClipboardPaste size={14} className="ui-accent-text" />
              Paste API key or CC-Switch JSON
            </span>
            <span className="text-[10.5px] font-normal text-muted-foreground">Auto-detects &amp; saves immediately</span>
          </span>
          <textarea
            rows={2}
            value={pasteBox}
            spellCheck={false}
            data-testid="ai-smart-paste"
            placeholder={`Paste sk-... key, DEEPSEEK_API_KEY=..., or { "apiKey": "...", "baseUrl": "...", "model": "..." }`}
            onPaste={event => {
              const pasted = event.clipboardData.getData('text')
              if (pasted) {
                event.preventDefault()
                applyPaste(pasted, true)
              }
            }}
            onChange={event => applyPaste(event.target.value, false)}
            className="mt-2.5 w-full resize-none rounded-2xl border border-white/75 bg-white/80 px-3.5 py-2.5 font-mono text-[12px] text-foreground outline-none transition placeholder:text-muted-foreground/70 focus:border-primary/60 focus:ring-2 focus:ring-primary/25"
          />
        </label>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <KeyRound size={12} className="ui-accent-2-text" />
            Active endpoint: <code className="rounded-lg bg-white/75 px-2 py-0.5 text-[10.5px] text-foreground">{config.baseUrl}</code>
            <span>·</span>
            <code className="rounded-lg bg-white/75 px-2 py-0.5 text-[10.5px] text-foreground">{config.model}</code>
          </span>
          <button
            type="button"
            onClick={() => setShowAdvanced(open => !open)}
            className="ui-accent-text text-[11px] font-semibold hover:underline"
          >
            {showAdvanced ? 'Hide optional overrides' : 'Model & endpoint options'}
          </button>
        </div>

        {config.lastTestNote && (
          <p className={`mt-2 text-[11px] font-medium ${config.lastTestOk ? 'text-[#0f766e]' : 'text-rose-600'}`} data-testid="ai-test-result">
            {config.lastTestNote}
          </p>
        )}

        {showAdvanced && (
          <div className="mt-3 grid gap-3 border-t border-white/70 pt-3 sm:grid-cols-2">
            <label className="block text-[11px] font-semibold text-foreground">
              Base URL
              <input
                type="url"
                value={config.baseUrl}
                onChange={event => save({ ...config, baseUrl: event.target.value }, false)}
                className="mt-1.5 h-10 w-full rounded-xl border border-white/80 bg-[#f7f9fd] px-3 text-[12px] outline-none focus:border-[#5E8BFF]"
              />
            </label>
            <label className="block text-[11px] font-semibold text-foreground">
              Model
              <input
                type="text"
                value={config.model}
                list={`ai-models-${config.provider}`}
                onChange={event => save({ ...config, model: event.target.value }, false)}
                className="mt-1.5 h-10 w-full rounded-xl border border-white/80 bg-[#f7f9fd] px-3 text-[12px] outline-none focus:border-[#5E8BFF]"
              />
              <datalist id={`ai-models-${config.provider}`}>
                {currentPreset.models.map(item => <option key={item} value={item} />)}
              </datalist>
            </label>
          </div>
        )}
      </div>

      {/* Proactive toggle & link to dedicated Personality settings in Customize */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/65 bg-white/35 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
          <span>Speaking style follows your pet&apos;s personality in Customize.</span>
          <Link
            to="/customize"
            onClick={() => onNavigateCustomize?.()}
            className="ui-accent-text inline-flex items-center gap-0.5 font-semibold hover:underline"
          >
            Edit personality <ArrowUpRight size={12} />
          </Link>
        </div>
        <label className="flex items-center gap-2.5 text-[11.5px] font-medium text-foreground">
          <span>Proactive messages</span>
          <Switch
            checked={config.proactiveEnabled}
            onCheckedChange={checked => {
              save({ ...config, proactiveEnabled: checked }, false)
              toast(checked ? 'Proactive cottage messages enabled.' : 'Proactive messages paused.')
            }}
            aria-label="Enable proactive companion messages"
          />
        </label>
      </div>
    </section>
  )
}
