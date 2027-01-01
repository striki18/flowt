export const trackSkills = ['Articulation','Sentence flow','Control','Pace','Pauses','Fluency','Vocabulary'] as const
export type TrackSkill = typeof trackSkills[number]
export const audioTrackSkills = new Set<TrackSkill>(['Articulation','Pace','Pauses','Fluency'])
