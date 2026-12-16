import { Button, SearchField, Select, Tag, theme, useColors, useControllableState } from '@squilp/react-native';
import { activeFilters, filterAll, filterOptions, filterWords, type FilterBarProps as SharedFilterBarProps } from '@volleyxp/core';
import { Text as NativeText, View } from 'react-native';

export type FilterBarProps = SharedFilterBarProps;

// Filters, a search, the active filters as removable tags and the result
// count, announced politely as it changes (0129).
export function FilterBar({ filters, values, defaultValues = {}, onValuesChange, searchLabel, query, defaultQuery = '', onQueryChange, resultCount, resultText = filterWords.results }: FilterBarProps) {
  const colors = useColors();
  const [chosen, setChosen] = useControllableState({ value: values, defaultValue: defaultValues, onChange: onValuesChange });
  const [text, setText] = useControllableState({ value: query, defaultValue: defaultQuery, onChange: onQueryChange });
  const active = activeFilters(filters, chosen);
  const set = (key: string, value: string) => setChosen({ ...chosen, [key]: value === filterAll ? '' : value });
  return (
    <View style={{ gap: theme.space.stack.sm }}>
      {searchLabel && <SearchField label={searchLabel} value={text} onValueChange={setText} />}
      {filters.map((filter) => (
        <Select key={filter.key} label={filter.label} options={filterOptions(filter)} value={chosen[filter.key] || filterAll} onValueChange={(value) => set(filter.key, value)} />
      ))}
      {active.length > 0 && (
        <View role="group" aria-label={filterWords.active} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.inline.sm }}>
          {active.map((entry) => (
            <Tag key={entry.key} onRemove={() => set(entry.key, '')}>
              {`${entry.filterLabel}: ${entry.label}`}
            </Tag>
          ))}
          <Button variant="tertiary" size="sm" onPress={() => setChosen(Object.fromEntries(filters.map((filter) => [filter.key, ''])))}>
            {filterWords.clear}
          </Button>
        </View>
      )}
      {resultCount !== undefined && (
        <NativeText aria-live="polite" style={[theme.text.body.sm, { color: colors.textMuted }]}>
          {resultText(resultCount)}
        </NativeText>
      )}
    </View>
  );
}
