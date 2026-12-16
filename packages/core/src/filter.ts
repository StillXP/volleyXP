// Filters for season, division and team, with a search, the active filters as
// removable tags and a result count announced as it changes (decision record
// 0129). Built on Squilp's Select, Search field and Tag. A promotion
// candidate: nothing in it is volleyball's own.

/** One choice a filter offers. */
export interface FilterBarOption {
  value: string;
  label: string;
}

/** One filter, drawn as a Select. */
export interface FilterBarFilter {
  /** Names the filter in values. */
  key: string;
  /** The Select's label, such as "Season". */
  label: string;
  options: FilterBarOption[];
  /** The first choice, which turns the filter off, such as "All seasons". Defaults to "All". */
  allLabel?: string;
}

/** The props FilterBar has on every platform. */
export interface FilterBarProps {
  filters: FilterBarFilter[];
  /** Each filter's chosen value, by key, when the parent controls them. "" or no entry is all. */
  values?: Record<string, string>;
  /** The first values, when the bar keeps its own. */
  defaultValues?: Record<string, string>;
  /** Called with every filter's value after one changes, including from a tag or Clear filters. */
  onValuesChange?: (values: Record<string, string>) => void;
  /** The search field's label, such as "Search teams". Without it, there is no search. */
  searchLabel?: string;
  /** The search text, when the parent controls it. */
  query?: string;
  /** The first search text, when the bar keeps its own. */
  defaultQuery?: string;
  /** Called with the search text on each change. */
  onQueryChange?: (query: string) => void;
  /** How many results the filters leave. Shown under the bar and announced politely when it changes. */
  resultCount?: number;
  /** How the count reads, such as (n) => `${n} matches`. Defaults to "n results". */
  resultText?: (count: number) => string;
}

/** The value a Select holds for "all", so the platforms' Selects never hold "", which the web shows as its placeholder. */
export const filterAll = '*';

export const filterWords = {
  all: 'All',
  clear: 'Clear filters',
  active: 'Active filters',
  results: (count: number) => (count === 1 ? '1 result' : `${count} results`),
} as const;

/** The options a filter's Select shows: the all choice first. */
export function filterOptions(filter: FilterBarFilter): FilterBarOption[] {
  return [{ value: filterAll, label: filter.allLabel ?? filterWords.all }, ...filter.options];
}

/** The filters that are on, in the bar's order, with the label of the value chosen, for tags. A value no option has is left out. */
export function activeFilters(filters: readonly FilterBarFilter[], values: Record<string, string>) {
  return filters.flatMap((filter) => {
    const option = filter.options.find((entry) => entry.value === values[filter.key]);
    return option ? [{ key: filter.key, filterLabel: filter.label, value: option.value, label: option.label }] : [];
  });
}
