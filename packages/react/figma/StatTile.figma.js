// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=210-76
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/StatTile/StatTile.tsx
// component=StatTile
import figma from 'figma'
const instance = figma.selectedInstance

const label = instance.getString('label')
const value = instance.getString('value')
const detail = instance.getBoolean('showDetail') ? instance.getString('detail') : ''
const change = instance.getBoolean('showChange') ? instance.getString('change') : ''
const tone = instance.getEnum('tone', { neutral: 'neutral', positive: 'positive', negative: 'negative' })

export default {
  example: figma.code`<StatTile label=${JSON.stringify(label)} value=${JSON.stringify(value)}${detail ? ` detail=${JSON.stringify(detail)}` : ''}${change ? ` change={{ text: ${JSON.stringify(change)}${tone === 'neutral' ? '' : `, tone: '${tone}'`} }}` : ''} />`,
  imports: ["import { StatTile } from '@volleyxp/react'"],
  id: 'stat-tile',
  metadata: { nestable: true },
}
