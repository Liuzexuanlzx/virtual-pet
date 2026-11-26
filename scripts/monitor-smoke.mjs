const healthUrl = process.env.WORLD_HEALTH_URL || 'http://127.0.0.1:8787/health'
const metricsUrl = process.env.WORLD_METRICS_URL || healthUrl.replace(/\/health$/, '/metrics')
const healthResponse = await fetch(healthUrl)
const health = await healthResponse.json()
if (!healthResponse.ok || !health.ok || !health.release || !health.limits) throw new Error(`Health endpoint is invalid: ${JSON.stringify(health)}`)
const metricsResponse = await fetch(metricsUrl)
const metrics = await metricsResponse.text()
const contentType = metricsResponse.headers.get('content-type') || ''
if (!metricsResponse.ok || !contentType.startsWith('text/plain')) throw new Error(`Metrics content type is invalid: ${contentType}`)
for (const metric of ['virtual_pet_clients', 'virtual_pet_players', 'virtual_pet_active_zones', 'virtual_pet_uptime_seconds', 'virtual_pet_release_info']) {
  if (!metrics.includes(metric)) throw new Error(`Prometheus metric is missing: ${metric}`)
}
console.log(JSON.stringify({
  ok: true,
  release: health.release,
  clients: health.clients,
  metricsContentType: contentType,
  metricsBytes: Buffer.byteLength(metrics),
}, null, 2))
