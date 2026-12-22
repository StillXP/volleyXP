import { Button, SearchField, Select, Tag, useControllableState } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { activeFilters, filterAll, filterOptions, filterWords, type FilterBarProps as SharedFilterBarProps } from '@volleyxp/core';
import styles from './FilterBar.module.css';

export type FilterBarProps = SharedFilterBarProps;

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

// Filters, a search, the active filters as removable tags and the result
// count, announced politely as it changes (0129).
export function FilterBar({ filters, values, defaultValues = {}, onValuesChange, searchLabel, query, defaultQuery = '', onQueryChange, resultCount, resultText = filterWords.results }: FilterBarProps) {
  const [chosen, setChosen] = useControllableState({ value: values, defaultValue: defaultValues, onChange: onValuesChange });
  const [text, setText] = useControllableState({ value: query, defaultValue: defaultQuery, onChange: onQueryChange });
  const active = activeFilters(filters, chosen);
  const set = (key: string, value: string) => setChosen({ ...chosen, [key]: value === filterAll ? '' : value });
  return (
    <div className={styles.bar}>
      <div className={styles.fields}>
        {searchLabel && (
          <div className={styles.search}>
            <SearchField label={searchLabel} value={text} onValueChange={setText} />
          </div>
        )}
        {filters.map((filter) => (
          <div key={filter.key} className={styles.filter}>
            <Select label={filter.label} options={filterOptions(filter)} value={chosen[filter.key] || filterAll} onValueChange={(value) => set(filter.key, value)} />
          </div>
        ))}
      </div>
      {active.length > 0 && (
        <div className={styles.active} role="group" aria-label={filterWords.active}>
          {active.map((entry) => (
            <Tag key={entry.key} onRemove={() => set(entry.key, '')}>
              {`${entry.filterLabel}: ${entry.label}`}
            </Tag>
          ))}
          <Button variant="tertiary" size="sm" onPress={() => setChosen(Object.fromEntries(filters.map((filter) => [filter.key, ''])))}>
            {filterWords.clear}
          </Button>
        </div>
      )}
      {resultCount !== undefined && (
        <p className={cx(styles.count, textStyles['body-sm'])} role="status">
          {resultText(resultCount)}
        </p>
      )}
    </div>
  );
}
