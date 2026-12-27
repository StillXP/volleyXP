// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=316-121
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/SiteHeader/SiteHeader.tsx
// component=SiteHeader
import figma from 'figma'
const instance = figma.selectedInstance

const signedIn = instance.getEnum('signedIn', { true: true, false: false })

export default {
  example: figma.code`<SiteHeader places={places} value={place}${signedIn ? ' account={{ name, href }}' : ''} signInHref="/sign-in" onNavigate={navigate} />`,
  imports: ["import { SiteHeader } from '@volleyxp/react'"],
  id: 'site-header',
  metadata: { nestable: true },
}
