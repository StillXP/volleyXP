// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=186-467
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/StandingsTable/StandingsTable.tsx
// component=StandingsTable
import figma from 'figma'
const instance = figma.selectedInstance

const caption = instance.getString('caption')
const hidden = !instance.getBoolean('showCaption')
// The note is written from advancing: "The top 2 teams reach the playoffs."
const note = instance.getBoolean('showNote') ? instance.getString('note') : ''
const advancing = note ? (note.match(/top (\d+)/)?.[1] ?? '1') : ''
// layout is Figma's: code stacks the rows on narrow screens by itself.
instance.getEnum('layout', { table: 'table', stacked: 'stacked' })
// Destinations are data on each team (0148), and take the Playoffs badge's place
// in code, which draws it from advancing; showPlayoffs only hides it in Figma.
instance.getBoolean('showPlayoffs')
const teams = instance.getBoolean('showDestinations') ? 'teams /* each with destination: { label, tone, href } */' : 'teams'

export default {
  example: figma.code`<StandingsTable caption=${JSON.stringify(caption)} teams={${teams}}${advancing ? ` advancing={${advancing}}` : ''}${hidden ? ' hideCaption' : ''} />`,
  imports: ["import { StandingsTable } from '@volleyxp/react'"],
  id: 'standings-table',
  metadata: { nestable: false },
}
