// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=211-176
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/ScheduleList/ScheduleList.tsx
// component=ScheduleList
import figma from 'figma'
const instance = figma.selectedInstance

// The matches come from the app's data; the drawn groups are an example.
const tabs = instance.getEnum('tabs', { true: true, false: false })

export default {
  example: figma.code`<ScheduleList matches={matches} timeZone={venue.timeZone}${tabs ? " groupings={['day', 'court', 'round']}" : ''} />`,
  imports: ["import { ScheduleList } from '@volleyxp/react'"],
  id: 'schedule-list',
  metadata: { nestable: false },
}
