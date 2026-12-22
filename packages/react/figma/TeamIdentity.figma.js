// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=184-83
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/TeamIdentity/TeamIdentity.tsx
// component=TeamIdentity
import figma from 'figma'
const instance = figma.selectedInstance

const name = instance.getString('name')
const detail = instance.getBoolean('showDetail') ? instance.getString('detail') : ''
const size = instance.getEnum('size', { sm: 'sm', md: 'md', lg: 'lg' })

export default {
  example: figma.code`<TeamIdentity name=${JSON.stringify(name)}${detail ? ` detail=${JSON.stringify(detail)}` : ''}${size === 'md' ? '' : ` size="${size}"`} />`,
  imports: ["import { TeamIdentity } from '@volleyxp/react'"],
  id: 'team-identity',
  metadata: { nestable: true },
}
