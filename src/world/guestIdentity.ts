const RESERVED_GUEST_NAMES = new Set([
  'admin', 'administrator', 'moderator', 'mod', 'system', 'official', 'support',
  'virtualpet', 'virtualpetworld', 'developer', 'dev', 'staff', 'owner', 'host',
  'gamemaster', 'gameadmin', 'security', 'trustandsafety', 'helpdesk', 'staffteam',
])

export function normalizedGuestName(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function cleanGuestName(value: string) {
  return Array.from(value.normalize('NFKC'))
    .filter(character => {
      const code = character.charCodeAt(0)
      return code >= 32 && code !== 127 && !(code >= 0x200b && code <= 0x200d) && code !== 0x2060 && code !== 0xfeff
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18)
}

export function isReservedGuestName(value: string) {
  const normalized = normalizedGuestName(value)
  return !normalized || RESERVED_GUEST_NAMES.has(normalized)
}
