import type { Accent, Assessment, SessionConfig } from './services'

type Turn = { speaker: 'user' | 'coach'; text: string }
export type VoiceConnection = {
  sendAudio(chunk: Blob): void
  sendText(text: string): void
  pause(): void
  resume(): void
  close(): void
}
// Future adapter receives a short-lived token from a server, never an API key in the client.
export interface GeminiService {
  connect(input: { session: SessionConfig; accent: Accent }, events: { onAudio(audio: Blob): void; onCaption(turn: Turn): void; onError(error: Error): void }): Promise<VoiceConnection>
  assess(input: { session: SessionConfig; duration: number; turns: Turn[]; audio?: Blob }): Promise<Assessment>
}

interface PracticeService {
  reply(config: SessionConfig, turn: number): string
  assess(config: SessionConfig, duration: number, turn: number, notes: string): Assessment
}

export const simulatedCoach: PracticeService = {
  reply(config, turn) { return config.prompts[turn] ?? 'That’s the last prompt. Finish when you’re ready to see your simulated scorecard.' },
  assess(config, duration, turn, notes) {
    const names = config.track === 'flow' ? ['Opener', 'Discovery', 'Objections', 'Close', 'Clarity', 'Flow', 'Vocabulary', 'Presence'] : ['Clarity', 'Flow', 'Vocabulary', 'Presence']
    const offset = [...config.itemId].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
    const skills = names.map((name, i) => ({ name, value: (56 + (offset + i * 7 + Math.min(7, turn) * 2 + Math.min(10, Math.floor(duration / 10))) % 27) / 10 }))
    const words = notes.toLowerCase().match(/\p{L}[\p{L}’'-]*/gu) ?? []
    const counts = new Map<string, number>()
    words.filter(word => word.length > 3).forEach(word => counts.set(word, (counts.get(word) ?? 0) + 1))
    const repeated = [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([word, count]) => `${word} ×${count}`)
    return {
      source: 'simulated', skills, overall: Math.round(skills.reduce((sum, skill) => sum + skill.value, 0) / skills.length * 10) / 10,
      feedback: 'Sample feedback: lead with one clear point, then pause to let it land.',
      exercise: config.track === 'flow' ? 'Repeat your opener in 20 seconds. Include one relevant reason for the call, then ask one open question.' : 'Record the same idea a second time. Replace one vague word and leave a beat before the final sentence.',
      repeated, alternatives: ['good → useful, clear, effective', 'thing → name the specific object or action'], quote: notes.trim().slice(0, 180) || undefined,
    }
  },
}
