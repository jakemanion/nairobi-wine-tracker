import {
  countryFilterValue,
  selectedCountriesFromRegionFilters,
  type WineFilters,
} from '@/lib/wine-filters'

const GRAPE_FILTER_NONE = '__none__'
const COUNTRY_FILTER_NONE = '__none__'

function formatKsh(value: string): string {
  const n = parseFloat(value)
  if (!Number.isFinite(n)) return value
  return `${n.toLocaleString('en-KE', { maximumFractionDigits: 0 })} KSh`
}

function countOrAll(selectedCount: number, totalCount: number, isAll: boolean): string {
  if (isAll || (totalCount > 0 && selectedCount === totalCount)) return 'All'
  return String(selectedCount)
}

function typeSummary(filters: WineFilters): string {
  if (filters.styles.length === 0) return 'All'
  if (filters.styles.includes('__none__')) return 'none'
  return filters.styles.join(', ')
}

function shopsSummary(
  filters: WineFilters,
  storeCount: number,
  stores: string[] = [],
): string {
  const isAll = filters.disabledStores.length === 0
  if (isAll) return 'All'

  const selectedNames =
    stores.length > 0
      ? stores.filter((store) => !filters.disabledStores.includes(store))
      : []

  if (selectedNames.length > 0) return selectedNames.join(', ')

  const selectedCount = Math.max(0, storeCount - filters.disabledStores.length)
  if (selectedCount === 0) return 'none'
  return countOrAll(selectedCount, storeCount, false)
}

function grapesSummary(filters: WineFilters, grapeCount: number): string {
  if (filters.grapes.length === 0) return 'All'
  if (filters.grapes.includes(GRAPE_FILTER_NONE)) return '0'
  return countOrAll(filters.grapes.length, grapeCount, false)
}

function countriesSummary(filters: WineFilters, countryCount: number): string {
  if (filters.regions.length === 0) return 'All'
  if (filters.regions.includes(countryFilterValue(COUNTRY_FILTER_NONE))) return '0'
  const selected = selectedCountriesFromRegionFilters(filters.regions)
  return countOrAll(selected.length, countryCount, false)
}

function myWinesSummary(filters: WineFilters): string {
  const on: string[] = []
  if (filters.includeUnmarked) on.push('Unmarked')
  if (filters.includeBookmarked) on.push('Bookmarked')
  if (filters.includeBuyAgain) on.push('Buy Again')
  if (filters.includeDontBuyAgain) on.push("Don't buy again")
  if (filters.includeHidden) on.push('hidden')
  return on.length > 0 ? on.join(', ') : 'none'
}

export function buildListStateSummaryParts({
  filters,
  resultCount,
  storeCount = 0,
  stores = [],
  grapeCount = 0,
  countryCount = 0,
  includeMyWines = false,
  searchQuery = '',
  /** When true, omit filters that are still at their default / “All” state. */
  activeOnly = false,
}: {
  filters: WineFilters
  resultCount: number
  storeCount?: number
  /** When provided, partial shop filters show names instead of a count. */
  stores?: string[]
  grapeCount?: number
  countryCount?: number
  includeMyWines?: boolean
  searchQuery?: string
  activeOnly?: boolean
}): string[] {
  const trimmedSearch = searchQuery.trim()
  const parts: string[] = [
    `Showing ${resultCount} bottle${resultCount === 1 ? '' : 's'}`,
  ]

  if (trimmedSearch) {
    parts.push(`Searching for "${trimmedSearch}"`)
  }

  const typeActive = filters.styles.length > 0
  const shopsActive = filters.disabledStores.length > 0
  const grapesActive = filters.grapes.length > 0
  const countriesActive = filters.regions.length > 0
  const priceMax = filters.priceMax.trim()

  if (!activeOnly || typeActive) {
    parts.push(`Type: ${typeSummary(filters)}`)
  }
  if (!activeOnly || shopsActive) {
    parts.push(`Shops: ${shopsSummary(filters, storeCount, stores)}`)
  }
  if (priceMax) {
    parts.push(`Under: ${formatKsh(priceMax)}`)
  }
  if (filters.ourPicksOnly) {
    parts.push('Our Picks only')
  }
  if (!activeOnly || grapesActive) {
    parts.push(`Grapes: ${grapesSummary(filters, grapeCount)}`)
  }
  if (!activeOnly || countriesActive) {
    parts.push(`Countries: ${countriesSummary(filters, countryCount)}`)
  }

  if (includeMyWines) {
    const myWines = myWinesSummary(filters)
    if (!activeOnly || myWines !== 'none') {
      parts.push(`Showing my wines: ${myWines}`)
    }
  }

  return parts
}

export function buildListStateSummary(
  args: Parameters<typeof buildListStateSummaryParts>[0],
): string {
  return buildListStateSummaryParts(args).join(' · ')
}
