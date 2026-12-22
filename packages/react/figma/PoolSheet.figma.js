// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=256-271
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/PoolSheet/PoolSheet.tsx
// component=PoolSheet
import figma from 'figma'
const instance = figma.selectedInstance

const caption = instance.getString('caption')
const hidden = !instance.getBoolean('showCaption')
// layout is Figma's: code stacks the teams on narrow screens by itself.
instance.getEnum('layout', { table: 'table', stacked: 'stacked' })
// Destinations are data on each team (0148); code shows them once the pool is final.
const teams = instance.getBoolean('showDestinations') ? 'teams /* each with destination: { label, tone, href } */' : 'teams'

export default {
  example: figma.code`<PoolSheet caption=${JSON.stringify(caption)} teams={${teams}} matches={matches}${hidden ? ' hideCaption' : ''} />`,
  imports: ["import { PoolSheet } from '@volleyxp/react'"],
  id: 'pool-sheet',
  metadata: { nestable: false },
}
