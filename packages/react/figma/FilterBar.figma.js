// url=https://www.figma.com/design/SQUILP_LIBRARY/Squilp?node-id=185-1547
// source=https://github.com/StillXP/volleyXP/blob/main/packages/react/src/components/FilterBar/FilterBar.tsx
// component=FilterBar
import figma from 'figma'
const instance = figma.selectedInstance

const read = (name) => {
  const field = instance.findInstance(name)
  return field && field.type === 'INSTANCE' ? field.getString('label') : undefined
}
const search = instance.getBoolean('showSearch') ? read('search') : undefined
const filters = ['season', 'division'].map((key) => [key, read(key)]).filter(([, label]) => label)
const count = instance.getBoolean('showCount') ? instance.getString('count').match(/^(\d+)\s*(.*)$/) : null
// layout is Figma's: code stacks the bar on narrow screens by itself.
instance.getEnum('layout', { row: 'row', stacked: 'stacked' })

export default {
  example: figma.code`<FilterBar
  filters={[${filters.map(([key, label]) => `\n    { key: '${key}', label: ${JSON.stringify(label)}, options: ${key}Options },`).join('')}
  ]}
  onValuesChange={setValues}${search ? `\n  searchLabel=${JSON.stringify(search)}\n  onQueryChange={setQuery}` : ''}${count ? `\n  resultCount={${count[1]}}${count[2] && count[2] !== 'results' ? `\n  resultText={(count) => \`\${count} ${count[2]}\`}` : ''}` : ''}
/>`,
  imports: ["import { FilterBar } from '@volleyxp/react'"],
  id: 'filter-bar',
  metadata: { nestable: false },
}
