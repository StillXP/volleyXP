// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=187-127
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/MatchCard/MatchCard.tsx
// component=MatchCard
import figma from 'figma'
const instance = figma.selectedInstance

const status = instance.getEnum('Status', { Completed: 'completed', Live: 'live', Upcoming: 'upcoming' })
const full = instance.getBoolean('Show id and status')
// Code leaves the title out with scoreOnly.
const title = full && instance.getBoolean('Show title') ? instance.getString('Title') : ''
const shortId = instance.getString('Short id')
// The court and the time share one line in Figma, parted by a dot.
const [location, startTime] = instance.getString('Meta').split('·').map((part) => part.trim())

// Each team is a Match team row, with its own state, name, seed and scores.
const side = (number) => {
  const row = instance.findInstance(`Team ${number}`)
  if (!row || row.type !== 'INSTANCE') return `team${number}`
  const state = row.getEnum('State', { Known: 'known', Awaited: 'awaited', Playing: 'playing', Won: 'won', Lost: 'lost' })
  const placeholder = state === 'awaited'
  const played = !placeholder && state !== 'known'
  // A set still to come is blank in Figma.
  const scores = played ? [1, 2, ...(row.getBoolean('Third set') ? [3] : [])].map((set) => row.getString(`Set ${set}`).trim()).filter(Boolean) : []
  const parts = [
    `name: ${JSON.stringify(row.getString('Name'))}`,
    placeholder ? '' : `seed: ${row.getString('Seed')}`,
    `placeholder: ${placeholder}`,
    played ? `setScores: [${scores.join(', ')}], totalSets: ${row.getString('Sets won')}` : '',
    `winner: ${state === 'won'}`,
  ]
  return `{ ${parts.filter(Boolean).join(', ')} }`
}

export default {
  example: figma.code`<MatchCard${title ? `\n  title=${JSON.stringify(title)}` : ''}${full ? `\n  shortId="${shortId}"` : ''}
  status="${status}"
  team1={${side(1)}}
  team2={${side(2)}}${full && location ? `\n  location="${location}"` : ''}${full && startTime ? `\n  startTime="${startTime}"` : ''}${full ? '' : '\n  scoreOnly'}
/>`,
  imports: ["import { MatchCard } from '@volleyxp/react'"],
  id: 'match-card',
  metadata: { nestable: true },
}
