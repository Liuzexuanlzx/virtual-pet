import { BOT_PLAYERS } from '../world/worldData'
import { generatePetMessage, readAiConfig, type PetContextSnapshot } from './aiProvider'
import { readMemories, rememberMoment } from './memoryEngine'
import { traitLabel } from '../types/pet'

export interface PetLetter {
  id: string
  title: string
  salutation: string
  body: string
  signOff: string
  moodTag: string
  createdAt: number
  read: boolean
  viaAi: boolean
}

export interface DiaryReply {
  entryId: string
  petName: string
  text: string
  createdAt: number
  viaAi: boolean
}

export interface CircleComment {
  id: string
  authorName: string
  authorRole: 'owner' | 'pet' | 'resident'
  petBadge?: string
  text: string
  createdAt: number
}

export interface CirclePost {
  id: string
  authorName: string
  authorRole: 'owner' | 'pet' | 'resident'
  petBadge?: string
  location: string
  text: string
  likes: number
  likedByMe: boolean
  comments: CircleComment[]
  createdAt: number
}

const LETTERS_KEY = 'virtual-pet:letters-v1'
const DIARY_REPLIES_KEY = 'virtual-pet:diary-replies-v1'
const CIRCLE_KEY = 'virtual-pet:meadow-circle-v1'
const SOCIAL_EVENT = 'virtual-pet:companion-social-updated'

function notifySocial() {
  window.dispatchEvent(new CustomEvent(SOCIAL_EVENT))
}

export function subscribeCompanionSocial(listener: () => void): () => void {
  window.addEventListener(SOCIAL_EVENT, listener)
  return () => window.removeEventListener(SOCIAL_EVENT, listener)
}

function defaultLetters(petName: string): PetLetter[] {
  return [
    {
      id: 'letter-welcome-1',
      title: 'A little note from the sunlit rug',
      salutation: 'Dear friend,',
      body: `The afternoon light fell right across the wooden floor today and made the woven rug extra warm. I kept listening for your footsteps near the window. Whenever you have a quiet minute, let us have tea in the cottage or wander out to Sunny Meadow together.`,
      signOff: `Warm paws always, ${petName}`,
      moodTag: 'Sunlit & cozy',
      createdAt: Date.now() - 1_800_000,
      read: false,
      viaAi: false,
    },
  ]
}

export function readLetters(petName = 'Momo'): PetLetter[] {
  try {
    const raw = localStorage.getItem(LETTERS_KEY)
    if (!raw) return defaultLetters(petName)
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length ? parsed : defaultLetters(petName)
  } catch {
    return defaultLetters(petName)
  }
}

export function writeLetters(letters: PetLetter[]): PetLetter[] {
  const trimmed = letters.slice(0, 30)
  try {
    localStorage.setItem(LETTERS_KEY, JSON.stringify(trimmed))
  } catch {
    // ignore
  }
  notifySocial()
  return trimmed
}

export function markLetterRead(id: string, petName: string): PetLetter[] {
  return writeLetters(readLetters(petName).map(item => (item.id === id ? { ...item, read: true } : item)))
}

export function readDiaryReplies(): Record<string, DiaryReply> {
  try {
    const raw = localStorage.getItem(DIARY_REPLIES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function writeDiaryReply(reply: DiaryReply): Record<string, DiaryReply> {
  const next = { ...readDiaryReplies(), [reply.entryId]: reply }
  try {
    localStorage.setItem(DIARY_REPLIES_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
  notifySocial()
  return next
}

function defaultCirclePosts(petName: string): CirclePost[] {
  const now = Date.now()
  const aria = BOT_PLAYERS[0]
  const leo = BOT_PLAYERS[3]
  const kai = BOT_PLAYERS[6]
  return [
    {
      id: 'circle-seed-1',
      authorName: petName,
      authorRole: 'pet',
      petBadge: 'Cottage Host',
      location: 'Sunlit Cottage',
      text: 'Found the exact golden sunbeam spot on the woven rug. Taking a very serious afternoon tea break while waiting for you.',
      likes: 4,
      likedByMe: false,
      comments: [
        {
          id: 'c-seed-1',
          authorName: `${aria.name} & ${aria.pet.name}`,
          authorRole: 'resident',
          petBadge: aria.pet.species.replace(/^Mochi/, 'Mochi '),
          text: `${aria.pet.name} says save us a warm biscuit! We are heading over from Welcome Plaza.`,
          createdAt: now - 1_200_000,
        },
      ],
      createdAt: now - 2_400_000,
    },
    {
      id: 'circle-seed-2',
      authorName: `${leo.name} & ${leo.pet.name}`,
      authorRole: 'resident',
      petBadge: 'Welcome Plaza',
      location: 'Central Fountain',
      text: `${leo.pet.name} spent ten full minutes watching the lotus blossoms float around the fountain pool today.`,
      likes: 6,
      likedByMe: false,
      comments: [
        {
          id: 'c-seed-2',
          authorName: `${kai.name} & ${kai.pet.name}`,
          authorRole: 'resident',
          petBadge: 'Meadow Neighbor',
          text: `${kai.pet.name} tried to wave at the water lilies too!`,
          createdAt: now - 3_100_000,
        },
      ],
      createdAt: now - 5_400_000,
    },
  ]
}

export function readCirclePosts(petName = 'Momo'): CirclePost[] {
  try {
    const raw = localStorage.getItem(CIRCLE_KEY)
    if (!raw) return defaultCirclePosts(petName)
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length ? parsed : defaultCirclePosts(petName)
  } catch {
    return defaultCirclePosts(petName)
  }
}

export function writeCirclePosts(posts: CirclePost[]): CirclePost[] {
  const trimmed = posts.slice(0, 40)
  try {
    localStorage.setItem(CIRCLE_KEY, JSON.stringify(trimmed))
  } catch {
    // ignore
  }
  notifySocial()
  return trimmed
}

export function toggleCircleLike(postId: string, petName: string): CirclePost[] {
  return writeCirclePosts(
    readCirclePosts(petName).map(post =>
      post.id === postId
        ? { ...post, likedByMe: !post.likedByMe, likes: post.likedByMe ? Math.max(0, post.likes - 1) : post.likes + 1 }
        : post,
    ),
  )
}

export function addCircleComment(postId: string, comment: Omit<CircleComment, 'id' | 'createdAt'>, petName: string): CirclePost[] {
  const full: CircleComment = {
    ...comment,
    id: `cc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
  }
  return writeCirclePosts(
    readCirclePosts(petName).map(post =>
      post.id === postId ? { ...post, comments: [...post.comments, full] } : post,
    ),
  )
}

function localPersonalityTone(pet: PetContextSnapshot): { greeting: string; style: string } {
  const [energy, social] = pet.custom.traits
  if (energy >= 65) return { greeting: 'Hi hi!', style: 'bouncy and bright' }
  if (social <= 35) return { greeting: 'Um... hello,', style: 'shy and gentle' }
  return { greeting: 'Dear friend,', style: 'warm and unhurried' }
}

/** Generate a heartfelt asynchronous letter from the pet (AI-powered when connected, rich local fallback otherwise). */
export async function composePetLetter(pet: PetContextSnapshot): Promise<PetLetter> {
  const config = readAiConfig()
  const memories = readMemories().slice(0, 4)
  const topMem = memories[0]?.text || 'our cozy afternoon together in the cottage'
  const energyWord = traitLabel(0, pet.custom.traits[0])
  const socialWord = traitLabel(1, pet.custom.traits[1])
  const tone = localPersonalityTone(pet)

  let body = `I was thinking about "${topMem}" while curling up on the warm rug. My energy feels ${pet.energy}% and fullness is ${pet.fullness}%, and being ${energyWord.toLowerCase()} & ${socialWord.toLowerCase()} makes me appreciate every quiet minute we share. Come sit by the cottage window with me whenever you need a soft pause.`
  let viaAi = false

  if (config.apiKey.trim()) {
    const res = await generatePetMessage({
      config,
      pet,
      history: [],
      trigger: 'reply',
      detail: `Write a short, heartfelt 3-sentence personal letter to your owner reflecting on our shared memories (${memories.map(m => m.text).join('; ')}). Do not include a subject line or signature; just the warm letter body.`,
    })
    if (res.ok && res.text) {
      body = res.text.trim()
      viaAi = true
    }
  }

  const titles = [
    `From ${pet.custom.name}, by the cottage window`,
    'A warm little letter folded under the lamp',
    'Notes from the woven rug today',
    'Thinking of you in the quiet afternoon',
  ]
  const letter: PetLetter = {
    id: `letter-${Date.now()}`,
    title: titles[Math.floor(Math.random() * titles.length)],
    salutation: tone.greeting,
    body,
    signOff: `Always beside you, ${pet.custom.name}`,
    moodTag: `${energyWord} · ${socialWord}`,
    createdAt: Date.now(),
    read: false,
    viaAi,
  }
  writeLetters([letter, ...readLetters(pet.custom.name)])
  return letter
}

/** Generate a warm pet reply to a newly written diary entry, and record it into long-term memory. */
export async function generateDiaryReply(
  entryId: string,
  entryText: string,
  pet: PetContextSnapshot,
): Promise<DiaryReply> {
  rememberMoment({
    text: `Diary note: "${entryText.slice(0, 140)}"`,
    category: 'milestone',
    weight: 4,
    source: 'diary',
  })

  const config = readAiConfig()
  let replyText = `${pet.custom.name} read your note carefully and nuzzled your hand — "I will tuck this moment safely into our star map."`
  let viaAi = false

  if (config.apiKey.trim()) {
    const res = await generatePetMessage({
      config,
      pet,
      history: [],
      trigger: 'reply',
      detail: `Your owner just wrote this diary entry in our shared Memories book: "${entryText}". Write a tender, in-character 1-2 sentence reply comment directly beneath their diary entry.`,
    })
    if (res.ok && res.text) {
      replyText = res.text.trim()
      viaAi = true
    }
  }

  const reply: DiaryReply = {
    entryId,
    petName: pet.custom.name,
    text: replyText,
    createdAt: Date.now(),
    viaAi,
  }
  writeDiaryReply(reply)
  return reply
}

/** Publish a new Meadow Circle post (by owner or pet) and trigger automatic replies from pet & a Sunny Meadow neighbor. */
export async function publishCirclePost(
  authorRole: 'owner' | 'pet',
  text: string,
  pet: PetContextSnapshot,
): Promise<CirclePost[]> {
  const clean = text.trim()
  const config = readAiConfig()
  let postText = clean

  if (authorRole === 'pet' && !postText) {
    postText = `Just finished stretching on the sunlit cottage rug! Fullness ${pet.fullness}%, energy ${pet.energy}% — ready for tea or a meadow walk.`
    if (config.apiKey.trim()) {
      const res = await generatePetMessage({
        config,
        pet,
        history: [],
        trigger: 'reply',
        detail: 'Write a short, cute 1-2 sentence social moment post for Meadow Circle about what you are doing right now in the cottage or Sunny Meadow.',
      })
      if (res.ok && res.text) postText = res.text.trim()
    }
  }

  const neighbor = BOT_PLAYERS[Math.floor(Math.random() * BOT_PLAYERS.length)]
  const comments: CircleComment[] = []

  if (authorRole === 'owner') {
    rememberMoment({
      text: `Posted in Meadow Circle: "${postText.slice(0, 120)}"`,
      category: 'playful',
      weight: 3.2,
      source: 'diary',
    })
    let petReply = `I saw your post right away! Coming over to sit beside you on the rug.`
    if (config.apiKey.trim()) {
      const res = await generatePetMessage({
        config,
        pet,
        history: [],
        trigger: 'reply',
        detail: `Your owner just posted this moment in Meadow Circle: "${postText}". Leave a warm 1-sentence comment as their companion.`,
      })
      if (res.ok && res.text) petReply = res.text.trim()
    }
    comments.push({
      id: `cc-pet-${Date.now()}`,
      authorName: pet.custom.name,
      authorRole: 'pet',
      petBadge: 'Your companion',
      text: petReply,
      createdAt: Date.now() + 200,
    })
  }

  comments.push({
    id: `cc-npc-${Date.now() + 1}`,
    authorName: `${neighbor.name} & ${neighbor.pet.name}`,
    authorRole: 'resident',
    petBadge: neighbor.pet.species.replace(/^Mochi/, 'Mochi '),
    text: `${neighbor.pet.name} wagged happily at this! ${neighbor.line}`,
    createdAt: Date.now() + 400,
  })

  const post: CirclePost = {
    id: `circle-${Date.now()}`,
    authorName: authorRole === 'owner' ? 'You' : pet.custom.name,
    authorRole,
    petBadge: authorRole === 'pet' ? 'Your companion' : 'Cottage Owner',
    location: authorRole === 'pet' ? 'Sunlit Cottage' : 'Sunny Meadow',
    text: postText,
    likes: 1 + Math.floor(Math.random() * 4),
    likedByMe: false,
    comments,
    createdAt: Date.now(),
  }

  return writeCirclePosts([post, ...readCirclePosts(pet.custom.name)])
}
