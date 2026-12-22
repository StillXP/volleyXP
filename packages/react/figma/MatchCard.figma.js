// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=187-127
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/MatchCard/MatchCard.tsx
// component=MatchCard
import figma from 'figma'
const instance = figma.selectedInstance

const status = instance.getEnum('Status', { Completed: 'completed', Live: 'live', Upcoming: 'upcoming' })
const placeholder = instance.getEnum('Teams', { Known: false, Placeholders: true })
const winner = instance.getEnum('Winner', { 'Team 1': 1, 'Team 2': 2, None: 0 })
const thirdSet = instance.getBoolean('Third set')
const full = instance.getBoolean('Show id and status')
const shortId = instance.getString('Short id')
// The court and the time share one line in Figma, parted by a dot.
const [location, startTime] = instance.getString('Meta').split('·').map((part) => part.trim())

const side = (number) => {
  const played = status !== 'upcoming' && !placeholder
  const scores = [1, 2, ...(thirdSet ? [3] : [])].map((set) => instance.getString(`Team ${number} set ${set}`))
  const parts = [
    `name: ${JSON.stringify(instance.getString(`Team ${number}`))}`,
    placeholder ? '' : `seed: ${instance.getString(`Seed ${number}`)}`,
    `placeholder: ${placeholder}`,
    played ? `setScores: [${scores.join(', ')}], totalSets: ${instance.getString(`Team ${number} sets won`)}` : '',
    `winner: ${winner === number}`,
  ]
  return `{ ${parts.filter(Boolean).join(', ')} }`
}

export default {
  example: figma.code`<MatchCard${full ? `\n  shortId="${shortId}"` : ''}
  status="${status}"
  team1={${side(1)}}
  team2={${side(2)}}${full && location ? `\n  location="${location}"` : ''}${full && startTime ? `\n  startTime="${startTime}"` : ''}${full ? '' : '\n  scoreOnly'}
/>`,
  imports: ["import { MatchCard } from '@volleyxp/react'"],
  id: 'match-card',
  metadata: { nestable: true },
}
