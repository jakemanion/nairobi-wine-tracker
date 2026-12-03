'use client'

import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { PreviewFilterMultiSelect } from '@/components/preview/preview-filter-multi-select'
import { UsageTipTarget } from '@/components/preview/usage-tip-target'
import { usePreviewTheme } from '@/components/preview/preview-theme-context'
import type { SortCriterion, SortFieldKey } from '@/components/wine-filter-panel'
import {
  BEST_UNDER_PRICE_PRESETS,
  countryFilterValue,
  countryFiltersFromSelection,
  selectedCountriesFromRegionFilters,
  type WineFilters,
} from '@/lib/wine-filters'
import { buildListStateSummaryParts } from '@/lib/preview/list-state-summary'
import type { PreviewColors } from '@/lib/preview/preview-colors'
import type { UsageTipId } from '@/lib/preview/usage-tips'

type PriceBounds = {
  min: number
  max: number
  median: number
}

type MobileV2ToolbarProps = {
  filters: WineFilters
  onFiltersChange: (filters: WineFilters) => void
  filterOptions: {
    stores: string[]
    grapes: string[]
    styles: string[]
    countries: string[]
  }
  primarySort: SortCriterion
  onPrimarySortChange: (next: SortCriterion) => void
  onSecondarySortChange: (next: SortCriterion) => void
  resultCount: number
  priceBounds: PriceBounds | null
  searchQuery: string
  onSearchChange: (query: string) => void
  onSearchFocus?: (input: HTMLInputElement) => void
}

const GRAPE_FILTER_NONE = '__none__'
const COUNTRY_FILTER_NONE = '__none__'
const CONTROL_FONT_SIZE = 18
const MENU_FONT_SIZE = 18
/**
 * Explicit px — do not use FILTER_CONTROL_HEIGHT / the shared CSS var here.
 * globals.css redefines --preview-filter-bar-control-height on
 * .preview-filter-panel-shell to 27.5px on mobile.
 */
const CONTROL_HEIGHT_PX = 45
const TRIGGER_HEIGHT = CONTROL_HEIGHT_PX

const QUICK_SORT_OPTIONS: Array<{
  value: string
  key: SortFieldKey
  label: string
  dir: 'asc' | 'desc'
}> = [
  { value: 'value_score:desc', key: 'value_score', label: 'Value for money', dir: 'desc' },
  { value: 'winery:asc', key: 'winery', label: 'Producer name', dir: 'asc' },
  { value: 'wine_name:asc', key: 'wine_name', label: 'Wine name', dir: 'asc' },
  { value: 'store_prices:asc', key: 'store_prices', label: 'Price (Lowest first)', dir: 'asc' },
  {
    value: 'store_prices:desc',
    key: 'store_prices',
    label: 'Price (Highest first)',
    dir: 'desc',
  },
  { value: 'vivino_rating:desc', key: 'vivino_rating', label: 'Quality', dir: 'desc' },
]

const STYLE_DISPLAY_ORDER = [
  'Red',
  'White',
  'Rosé',
  'Sparkling',
  'Sweet Red',
  'Sweet White',
  'Sweet Rosé',
  'Desert Wine',
] as const

function sortStylesForDisplay(styles: string[]): string[] {
  const orderIndex = new Map(
    STYLE_DISPLAY_ORDER.map((style, index) => [style.toLowerCase(), index]),
  )
  return [...styles].sort((a, b) => {
    const aIndex = orderIndex.get(a.toLowerCase())
    const bIndex = orderIndex.get(b.toLowerCase())
    if (aIndex != null && bIndex != null) return aIndex - bIndex
    if (aIndex != null) return -1
    if (bIndex != null) return 1
    return a.localeCompare(b, undefined, { sensitivity: 'base' })
  })
}

function filterSelectStyle(colors: PreviewColors, _active = false): CSSProperties {
  return {
    display: 'block',
    width: '100%',
    height: CONTROL_HEIGHT_PX,
    minHeight: CONTROL_HEIGHT_PX,
    fontSize: CONTROL_FONT_SIZE,
    lineHeight: 1.2,
    padding: '0 28px 0 10px',
    margin: 0,
    borderRadius: colors.panelRadius,
    cursor: 'pointer',
    fontFamily: 'var(--font-dm-sans), sans-serif',
    // Keep closed selects white (not greyed) even when no value is chosen.
    background: '#ffffff',
    // Same green outline on every filter control.
    border: `1px solid ${colors.accent}`,
    color: colors.summaryStrong,
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
    appearance: 'none',
    WebkitAppearance: 'none',
    MozAppearance: 'none',
  }
}

function buildPriceOptions(maxBound: number): number[] {
  const options: number[] = []
  let price = 1000
  while (price <= 4000 && price <= maxBound) {
    options.push(price)
    price += 250
  }
  price = 5000
  while (price <= 10000 && price <= maxBound) {
    options.push(price)
    price += 1000
  }
  price = 20000
  while (price <= maxBound) {
    options.push(price)
    price += 10000
  }
  return options
}

function isBestUnderActive(filters: WineFilters, primarySort: SortCriterion, price: number): boolean {
  return (
    filters.priceMax.trim() === String(price) &&
    primarySort.key === 'vivino_rating' &&
    primarySort.dir === 'desc'
  )
}

function activeBestUnderPrice(filters: WineFilters, primarySort: SortCriterion): string {
  const priceMax = filters.priceMax.trim()
  if (!priceMax) return ''
  const price = Number(priceMax)
  if (!BEST_UNDER_PRICE_PRESETS.includes(price as (typeof BEST_UNDER_PRICE_PRESETS)[number])) {
    return ''
  }
  return isBestUnderActive(filters, primarySort, price) ? priceMax : ''
}

function GridCell({ children, tipId }: { children: ReactNode; tipId?: UsageTipId }) {
  if (!tipId) return <div className="min-w-0">{children}</div>
  return (
    <UsageTipTarget tipId={tipId} className="min-w-0">
      {children}
    </UsageTipTarget>
  )
}

function FilterSelectClear({
  colors,
  label,
  onClear,
}: {
  colors: PreviewColors
  label: string
  onClear: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="mobile-v2-search-clear absolute top-1/2 inline-flex -translate-y-1/2 items-center justify-center rounded-sm hover:opacity-80"
      style={{
        right: 28,
        color: colors.muted,
        background: 'transparent',
        border: 'none',
        padding: 4,
        cursor: 'pointer',
        zIndex: 1,
      }}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onClear()
      }}
    >
      <X className="h-3 w-3" />
    </button>
  )
}

function MobileV2SortBar({
  colors,
  primarySort,
  onPrimarySortChange,
  onSecondarySortChange,
}: {
  colors: PreviewColors
  primarySort: SortCriterion
  onPrimarySortChange: (next: SortCriterion) => void
  onSecondarySortChange: (next: SortCriterion) => void
}) {
  const selectedValue =
    QUICK_SORT_OPTIONS.find(
      (option) => option.key === primarySort.key && option.dir === primarySort.dir,
    )?.value ??
    QUICK_SORT_OPTIONS.find((option) => option.key === primarySort.key)?.value ??
    QUICK_SORT_OPTIONS[0]!.value

  return (
    <UsageTipTarget tipId="sort-panel" className="mobile-v2-sort-row">
      <span
        className="mobile-v2-sort-label flex-shrink-0"
        style={{
          color: colors.summaryStrong,
          fontFamily: 'var(--font-dm-sans), sans-serif',
          fontSize: CONTROL_FONT_SIZE,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
        }}
      >
        Sort by
      </span>
      <div className="mobile-v2-sort-select-wrap">
        <select
          aria-label="Sort by"
          value={selectedValue}
          onChange={(event) => {
            const match = QUICK_SORT_OPTIONS.find((option) => option.value === event.target.value)
            if (!match) return
            onPrimarySortChange({ key: match.key, dir: match.dir })
            onSecondarySortChange({ key: 'none', dir: 'asc' })
          }}
          style={filterSelectStyle(colors, true)}
        >
          {QUICK_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </UsageTipTarget>
  )
}

/**
 * Mobile-v2 filter panel — scrolls with the wine list (not sticky).
 * Layout: 2-col dropdowns → full-width search → full-width sort.
 */
export function MobileV2Toolbar({
  filters,
  onFiltersChange,
  filterOptions,
  primarySort,
  onPrimarySortChange,
  onSecondarySortChange,
  resultCount,
  priceBounds,
  searchQuery,
  onSearchChange,
  onSearchFocus,
}: MobileV2ToolbarProps) {
  const { colors, visualStyle } = usePreviewTheme()
  const priceMaxBound = priceBounds?.max ?? 10000
  const bestUnderValue = activeBestUnderPrice(filters, primarySort)
  const toolsValue = filters.ourPicksOnly
    ? 'our-picks'
    : bestUnderValue
      ? `best-under:${bestUnderValue}`
      : ''
  const orderedStyles = sortStylesForDisplay(filterOptions.styles)

  const allShopsEnabled = filters.disabledStores.length === 0
  const selectedShops = allShopsEnabled
    ? []
    : filterOptions.stores.filter((store) => !filters.disabledStores.includes(store))
  const shopsAllSelected = allShopsEnabled

  const stylesAllSelected = filters.styles.length === 0
  const selectedStyles = stylesAllSelected ? [] : filters.styles

  const grapesAllSelected = filters.grapes.length === 0
  const selectedGrapes =
    grapesAllSelected || filters.grapes.includes(GRAPE_FILTER_NONE) ? [] : filters.grapes

  const selectedCountries = selectedCountriesFromRegionFilters(filters.regions)
  const countriesAllSelected = filters.regions.length === 0
  const selectedCountriesForUi =
    countriesAllSelected || filters.regions.includes(countryFilterValue(COUNTRY_FILTER_NONE))
      ? []
      : selectedCountries

  const toolsActive =
    filters.styles.length > 0 ||
    filters.disabledStores.length > 0 ||
    Boolean(filters.priceMax.trim()) ||
    filters.grapes.length > 0 ||
    filters.regions.length > 0 ||
    filters.ourPicksOnly

  const summaryParts = useMemo(
    () =>
      buildListStateSummaryParts({
        filters,
        resultCount,
        storeCount: filterOptions.stores.length,
        stores: filterOptions.stores,
        grapeCount: filterOptions.grapes.length,
        countryCount: filterOptions.countries.length,
        includeMyWines: false,
        searchQuery,
        activeOnly: true,
      }),
    [
      filters,
      filterOptions.countries.length,
      filterOptions.grapes.length,
      filterOptions.stores,
      resultCount,
      searchQuery,
    ],
  )
  const summaryText = summaryParts.join(' · ')

  function updateFilters(patch: Partial<WineFilters>) {
    onFiltersChange({ ...filters, ...patch })
  }

  function applyToolsSelection(value: string) {
    if (!value) {
      updateFilters({
        ourPicksOnly: false,
        ...(bestUnderValue ? { priceMax: '' } : {}),
      })
      return
    }

    if (value === 'our-picks') {
      updateFilters({
        ourPicksOnly: true,
        ...(bestUnderValue ? { priceMax: '' } : {}),
      })
      return
    }

    const price = Number(value.replace(/^best-under:/, ''))
    if (!Number.isFinite(price)) return
    updateFilters({ priceMax: String(price), ourPicksOnly: false })
    onPrimarySortChange({ key: 'vivino_rating', dir: 'desc' })
    onSecondarySortChange({ key: 'none', dir: 'asc' })
  }

  function applyShopSelection(next: string[]) {
    if (next.length === 0 || next.length === filterOptions.stores.length) {
      updateFilters({ disabledStores: [] })
      return
    }
    updateFilters({
      disabledStores: filterOptions.stores.filter((store) => !next.includes(store)),
    })
  }

  function applyStyleSelection(next: string[]) {
    if (next.length === 0 || next.length === filterOptions.styles.length) {
      updateFilters({ styles: [] })
      return
    }
    updateFilters({ styles: next })
  }

  function applyGrapeSelection(next: string[]) {
    if (next.length === 0) {
      updateFilters({ grapes: [GRAPE_FILTER_NONE] })
      return
    }
    updateFilters({ grapes: next })
  }

  function applyCountrySelection(next: string[]) {
    if (next.length === 0) {
      updateFilters({ regions: [countryFilterValue(COUNTRY_FILTER_NONE)] })
      return
    }
    updateFilters({ regions: countryFiltersFromSelection(next) })
  }

  return (
    <div
      id="mobile-v2-filter-panel"
      className="preview-filter-panel-shell overflow-hidden"
      style={{
        border: `1px solid ${
          visualStyle === 'trial'
            ? colors.cardBorder
            : toolsActive
              ? colors.toolbarBorderActive
              : colors.toolbarBorder
        }`,
        background: colors.toolbarBg,
        borderRadius: colors.panelRadius,
        boxShadow: visualStyle === 'trial' ? colors.cardShadow : undefined,
      }}
    >
      <div className="grid w-full grid-cols-2 gap-[11px] px-1.5 py-3">
        <div
          className="col-span-2 flex flex-col gap-2 text-center leading-snug"
          style={{
            color: colors.summaryText,
            fontFamily: 'var(--font-dm-sans), sans-serif',
            fontSize: 18,
            paddingBottom: 15,
          }}
        >
          <p className="m-0">
            Filter and search Nairobi&apos;s wine to discover what&apos;s worth buying, and what
            to avoid.
          </p>
          <p className="m-0">
            <b>Bookmark</b> the bottles you fancy, <b>hide</b>
            {' '}
            those you don&apos;t, and keep track of what you&apos;d <b>buy again</b>
            {' '}
            (and what you wouldn&apos;t...)
          </p>
        </div>

        <GridCell tipId="type-filter">
          <PreviewFilterMultiSelect
            colors={colors}
            label="Type"
            emptyMessage="No types in list"
            options={orderedStyles}
            selected={selectedStyles}
            selectAllActive={stylesAllSelected}
            onChange={applyStyleSelection}
            onSelectAll={() => updateFilters({ styles: [] })}
            selectAllLabel="All"
            allSelectedLabel="Type: All"
            menuFontSize={MENU_FONT_SIZE}
            triggerHeight={TRIGGER_HEIGHT}
            accentBorder
          />
        </GridCell>

        <GridCell tipId="shops-filter">
          {filterOptions.stores.length > 0 ? (
            <PreviewFilterMultiSelect
              colors={colors}
              label="Shops"
              emptyMessage="No shops in list"
              options={filterOptions.stores}
              selected={selectedShops}
              selectAllActive={shopsAllSelected}
              onChange={applyShopSelection}
              onSelectAll={() => updateFilters({ disabledStores: [] })}
              selectAllLabel="All"
              allSelectedLabel="Shops: All"
              menuFontSize={MENU_FONT_SIZE}
              triggerHeight={TRIGGER_HEIGHT}
              accentBorder
            />
          ) : (
            <select disabled aria-label="Shops" style={filterSelectStyle(colors)}>
              <option>Shops</option>
            </select>
          )}
        </GridCell>

        <GridCell tipId="best-under-panel">
          <div className="relative min-w-0">
            <select
              aria-label="Tools"
              value={toolsValue}
              onChange={(event) => applyToolsSelection(event.target.value)}
              style={{
                ...filterSelectStyle(colors, Boolean(toolsValue)),
                ...(toolsValue ? { paddingRight: 48 } : null),
              }}
            >
              <option value="">Tools</option>
              <optgroup label="Best bottles under…">
                {BEST_UNDER_PRICE_PRESETS.map((price) => (
                  <option key={price} value={`best-under:${price}`}>
                    Best under {price.toLocaleString()} KSh
                  </option>
                ))}
              </optgroup>
              <option value="our-picks">Our Picks only</option>
            </select>
            {toolsValue ? (
              <FilterSelectClear
                colors={colors}
                label="Clear tools"
                onClear={() => applyToolsSelection('')}
              />
            ) : null}
          </div>
        </GridCell>

        <GridCell tipId="highest-price-filter">
          <div className="relative min-w-0">
            <select
              aria-label="Highest price"
              value={bestUnderValue ? '' : filters.priceMax.trim() || ''}
              onChange={(event) => updateFilters({ priceMax: event.target.value })}
              style={{
                ...filterSelectStyle(
                  colors,
                  Boolean(filters.priceMax.trim() && !bestUnderValue),
                ),
                ...(filters.priceMax.trim() && !bestUnderValue ? { paddingRight: 48 } : null),
              }}
            >
              <option value="">Price limit</option>
              {buildPriceOptions(priceMaxBound).map((price) => (
                <option key={price} value={String(price)}>
                  Up to {price.toLocaleString()} KSh
                </option>
              ))}
            </select>
            {filters.priceMax.trim() && !bestUnderValue ? (
              <FilterSelectClear
                colors={colors}
                label="Clear price limit"
                onClear={() => updateFilters({ priceMax: '' })}
              />
            ) : null}
          </div>
        </GridCell>

        <GridCell tipId="grapes-filter">
          <PreviewFilterMultiSelect
            colors={colors}
            label="Grape"
            emptyMessage="No grapes in list"
            options={filterOptions.grapes}
            selected={selectedGrapes}
            selectAllActive={grapesAllSelected}
            onChange={applyGrapeSelection}
            onSelectAll={() => updateFilters({ grapes: [] })}
            selectAllLabel="All"
            allSelectedLabel="Grape: All"
            menuFontSize={MENU_FONT_SIZE}
            triggerHeight={TRIGGER_HEIGHT}
            accentBorder
          />
        </GridCell>

        <GridCell tipId="countries-filter">
          <PreviewFilterMultiSelect
            colors={colors}
            label="Country"
            emptyMessage="No countries in list"
            options={filterOptions.countries}
            selected={selectedCountriesForUi}
            selectAllActive={countriesAllSelected}
            onChange={applyCountrySelection}
            onSelectAll={() => updateFilters({ regions: [] })}
            selectAllLabel="All"
            allSelectedLabel="Country: All"
            menuFontSize={MENU_FONT_SIZE}
            triggerHeight={TRIGGER_HEIGHT}
            accentBorder
          />
        </GridCell>

        <div className="relative col-span-2 min-w-0">
          <Search
            aria-hidden
            className="mobile-v2-search-icon pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: colors.searchPlaceholder, left: 12 }}
          />
          <input
            type="search"
            value={searchQuery}
            placeholder="Search wine names and producers"
            aria-label="Search wine names and producers"
            className="mobile-v2-search-input box-border w-full leading-none focus:outline-none"
            style={{
              height: CONTROL_HEIGHT_PX,
              minHeight: CONTROL_HEIGHT_PX,
              paddingLeft: 40,
              paddingRight: searchQuery.trim() ? 40 : 12,
              background: colors.searchBg,
              border: `1px solid ${colors.accent}`,
              color: colors.searchText,
              borderRadius: colors.panelRadius,
              fontFamily: 'var(--font-dm-sans), sans-serif',
              fontSize: CONTROL_FONT_SIZE,
            }}
            onChange={(event) => onSearchChange(event.target.value)}
            onFocus={(event) => onSearchFocus?.(event.currentTarget)}
          />
          {searchQuery.trim() ? (
            <button
              type="button"
              aria-label="Clear search"
              className="mobile-v2-search-clear absolute top-1/2 inline-flex -translate-y-1/2 items-center justify-center rounded-sm hover:opacity-80"
              style={{
                right: 10,
                color: colors.muted,
                background: 'transparent',
                border: 'none',
                padding: 4,
                cursor: 'pointer',
              }}
              onClick={() => onSearchChange('')}
            >
              <X className="h-3 w-3" />
            </button>
          ) : null}
        </div>

        <div className="col-span-2 min-w-0 pt-1">
          <MobileV2SortBar
            colors={colors}
            primarySort={primarySort}
            onPrimarySortChange={onPrimarySortChange}
            onSecondarySortChange={onSecondarySortChange}
          />
        </div>

        <p
          className="col-span-2 m-0 w-full min-w-0 text-center"
          title={summaryText}
          style={{
            color: colors.summaryText,
            fontFamily: 'var(--font-dm-sans), sans-serif',
            fontSize: 15,
            lineHeight: 1.25,
            overflowWrap: 'anywhere',
          }}
        >
          {summaryText}
        </p>
      </div>
    </div>
  )
}
