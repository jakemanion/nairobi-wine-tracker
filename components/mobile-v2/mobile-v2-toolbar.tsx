'use client'

import { useMemo, type CSSProperties } from 'react'
import { Search } from 'lucide-react'
import {
  BestUnderToggles,
  ColourStyleToggles,
  FILTER_CONTROL_HEIGHT,
  PreviewSortBar,
} from '@/components/preview/preview-toolbar-quick-filters'
import { PreviewFilterMultiSelect } from '@/components/preview/preview-filter-multi-select'
import { UsageTipTarget } from '@/components/preview/usage-tip-target'
import { usePreviewTheme } from '@/components/preview/preview-theme-context'
import type { SortCriterion } from '@/components/wine-filter-panel'
import {
  BEST_UNDER_PRICE_PRESETS,
  countryFilterValue,
  countryFiltersFromSelection,
  selectedCountriesFromRegionFilters,
  type WineFilters,
} from '@/lib/wine-filters'
import { buildListStateSummaryParts } from '@/lib/preview/list-state-summary'
import type { PreviewColors } from '@/lib/preview/preview-colors'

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
}

const GRAPE_FILTER_NONE = '__none__'
const COUNTRY_FILTER_NONE = '__none__'
const CONTROL_FONT_SIZE = 20

function filterSelectStyle(colors: PreviewColors, active: boolean): CSSProperties {
  return {
    display: 'block',
    width: '100%',
    height: FILTER_CONTROL_HEIGHT,
    fontSize: CONTROL_FONT_SIZE,
    lineHeight: 1.2,
    padding: '0 28px 0 10px',
    margin: 0,
    borderRadius: colors.panelRadius,
    cursor: 'pointer',
    fontFamily: 'var(--font-dm-sans), sans-serif',
    background: active ? '#ffffff' : colors.buttonBg,
    border: `1px solid ${active ? colors.accent : colors.buttonBorder}`,
    color: active ? colors.summaryStrong : colors.buttonText,
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
    appearance: 'none',
    WebkitAppearance: 'none',
    MozAppearance: 'none',
  }
}

function chipStyle(colors: PreviewColors, active: boolean): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    height: FILTER_CONTROL_HEIGHT,
    padding: '0 10px',
    fontSize: CONTROL_FONT_SIZE,
    lineHeight: 1.2,
    borderRadius: colors.panelRadius,
    cursor: 'pointer',
    fontFamily: 'var(--font-dm-sans), sans-serif',
    background: active ? '#ffffff' : colors.buttonBg,
    border: `1px solid ${active ? colors.accent : colors.buttonBorder}`,
    color: active ? colors.summaryStrong : colors.buttonText,
    whiteSpace: 'nowrap',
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

function ShopChipRow({
  colors,
  stores,
  selected,
  onChange,
}: {
  colors: PreviewColors
  stores: string[]
  selected: string[]
  onChange: (stores: string[]) => void
}) {
  const selectedSet = new Set(selected)

  function toggleShop(store: string) {
    if (selectedSet.has(store)) {
      onChange(selected.filter((item) => item !== store))
      return
    }
    const next = [...selected, store]
    onChange(next.length === stores.length ? [] : next)
  }

  return (
    <div
      className="flex flex-nowrap items-center gap-1.5"
      role="group"
      aria-label="Shop"
    >
      <span
        className="flex-none font-semibold"
        style={{
          fontSize: CONTROL_FONT_SIZE,
          lineHeight: 1.2,
          color: colors.buttonText,
          fontFamily: 'var(--font-dm-sans), sans-serif',
        }}
      >
        Shop:
      </span>
      {stores.map((store) => {
        const isSelected = selectedSet.has(store)
        return (
          <button
            key={store}
            type="button"
            aria-pressed={isSelected}
            style={chipStyle(colors, isSelected)}
            onClick={() => toggleShop(store)}
          >
            {store}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Mobile-v2 filter panel — scrolls with the wine list (not sticky).
 * Layout: search → Type/Shop/Best chip rows → Price/Grape/Country → Sort.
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
}: MobileV2ToolbarProps) {
  const { colors, visualStyle } = usePreviewTheme()
  const priceMaxBound = priceBounds?.max ?? 10000
  const bestUnderValue = activeBestUnderPrice(filters, primarySort)

  const allShopsEnabled = filters.disabledStores.length === 0
  const selectedShops = allShopsEnabled
    ? []
    : filterOptions.stores.filter((store) => !filters.disabledStores.includes(store))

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
    filters.regions.length > 0

  const summaryParts = useMemo(
    () =>
      buildListStateSummaryParts({
        filters,
        resultCount,
        storeCount: filterOptions.stores.length,
        grapeCount: filterOptions.grapes.length,
        countryCount: filterOptions.countries.length,
        includeMyWines: false,
        searchQuery,
      }),
    [
      filters,
      filterOptions.countries.length,
      filterOptions.grapes.length,
      filterOptions.stores.length,
      resultCount,
      searchQuery,
    ],
  )
  const summaryText = summaryParts.join(' · ')

  function updateFilters(patch: Partial<WineFilters>) {
    onFiltersChange({ ...filters, ...patch })
  }

  function applyBestUnder(price: number | null) {
    if (price === null) {
      updateFilters({ priceMax: '' })
      return
    }
    updateFilters({ priceMax: String(price) })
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
      <div className="flex w-full flex-col gap-3 p-3">
        <div className="relative w-full min-w-0">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: colors.searchPlaceholder }}
          />
          <input
            type="search"
            value={searchQuery}
            placeholder="Search wine names"
            aria-label="Search wine names"
            className="box-border w-full pl-9 pr-2 leading-none focus:outline-none"
            style={{
              height: FILTER_CONTROL_HEIGHT,
              background: colors.searchBg,
              border: `1px solid ${colors.searchBorder}`,
              color: colors.searchText,
              borderRadius: colors.panelRadius,
              fontFamily: 'var(--font-dm-sans), sans-serif',
              fontSize: CONTROL_FONT_SIZE,
            }}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>

        <div className="flex w-full flex-col gap-2 overflow-x-auto overscroll-x-contain">
          <div className="flex w-max flex-col items-start gap-2">
            <UsageTipTarget tipId="type-filter" className="flex-none">
              <ColourStyleToggles
                colors={colors}
                styles={filterOptions.styles}
                filters={filters}
                onChange={(next) => updateFilters({ styles: next })}
              />
            </UsageTipTarget>

            {filterOptions.stores.length > 0 ? (
              <UsageTipTarget tipId="shops-filter" className="flex-none">
                <ShopChipRow
                  colors={colors}
                  stores={filterOptions.stores}
                  selected={selectedShops}
                  onChange={applyShopSelection}
                />
              </UsageTipTarget>
            ) : null}

            <UsageTipTarget tipId="best-under-panel" className="flex-none">
              <BestUnderToggles
                colors={colors}
                selectedPrice={bestUnderValue}
                onSelect={applyBestUnder}
              />
            </UsageTipTarget>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <UsageTipTarget tipId="highest-price-filter" className="min-w-0">
            <div className="relative w-full">
              <select
                aria-label="Highest price"
                value={bestUnderValue ? '' : filters.priceMax.trim() || ''}
                onChange={(event) => updateFilters({ priceMax: event.target.value })}
                style={filterSelectStyle(
                  colors,
                  Boolean(filters.priceMax.trim() && !bestUnderValue),
                )}
              >
                <option value="">Price</option>
                {buildPriceOptions(priceMaxBound).map((price) => (
                  <option key={price} value={String(price)}>
                    Up to {price.toLocaleString()} KSh
                  </option>
                ))}
              </select>
            </div>
          </UsageTipTarget>

          <UsageTipTarget tipId="grapes-filter" className="min-w-0">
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
            />
          </UsageTipTarget>

          <UsageTipTarget tipId="countries-filter" className="min-w-0">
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
            />
          </UsageTipTarget>
        </div>

        <div className="pt-3">
          <PreviewSortBar
            colors={colors}
            primarySort={primarySort}
            onPrimarySortChange={onPrimarySortChange}
            onSecondarySortChange={onSecondarySortChange}
          />
        </div>

        <p
          className="m-0 w-full min-w-0 text-center"
          title={summaryText}
          style={{
            color: colors.summaryText,
            fontFamily: 'var(--font-dm-sans), sans-serif',
            fontSize: 16,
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
