'use client'

/**
 * Primary mobile wine list (served from `/` below the `sm` breakpoint).
 * Desktop continues to use PreviewWineList.
 */

import '@/components/mobile-v2/mobile-v2.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { AdminVersionBadge } from '@/components/preview/admin-version-badge'
import { MobileV2ListFooter } from '@/components/mobile-v2/mobile-v2-list-footer'
import { MobileV2Toolbar } from '@/components/mobile-v2/mobile-v2-toolbar'
import {
  LoginPromptToastProvider,
  MobileLoginPromptToastSlot,
} from '@/components/preview/logged-out-login-prompt'
import {
  MobileMyWineMarkToastSlot,
  MyWineMarkToastProvider,
} from '@/components/preview/my-wine-mark-toast'
import { PreviewVirtualWineList } from '@/components/preview/preview-virtual-wine-list'
import { ShareListsModal } from '@/components/preview/share-lists-modal'
import { GettingStartedOnboarding } from '@/components/preview/getting-started-onboarding'
import { UsageTipsProvider } from '@/components/preview/usage-tips-context'
import { UsageTipsToggle } from '@/components/preview/usage-tips-toggle'
import { usePreviewTheme } from '@/components/preview/preview-theme-context'
import type { SortCriterion } from '@/components/wine-filter-panel'
import type { WineReview, WineRow } from '@/components/wine-table'
import { sortWines } from '@/components/wine-table'
import { withComputedValueScore } from '@/lib/calculate-value-score'
import type { StyleQualityOffsetTable } from '@/lib/ratings/quality-rating'
import type { ValueScoreAnchor } from '@/lib/ratings/value-anchors'
import { trackEvent } from '@/lib/analytics'
import { buildListStateSummaryParts } from '@/lib/preview/list-state-summary'
import {
  collectFilterOptions,
  computeListPriceBounds,
  countActiveFilters,
  EMPTY_WINE_FILTERS,
  type WineFilters,
} from '@/lib/wine-filters'
import { toPreviewWineCard } from '@/lib/preview/wine-card-model'
import { selectWinesForList } from '@/lib/wine-list-query'
import {
  createWineSearchIndex,
  hasActiveWineSearch,
  normalizeSearchText,
} from '@/lib/wine-search'

type DisplayWineRow = WineRow & { valueScore: number | null }

/** Phone-width content; desktop route wraps this in a device frame. */
const MOBILE_V2_CONTENT_MAX_WIDTH = '100%'
/** Matches analytics debounce; filters clear only when this applied search updates. */
const SEARCH_APPLY_DEBOUNCE_MS = 600

type MobileV2WineListProps = {
  wines: WineRow[]
  isLoggedIn: boolean
  isAdmin?: boolean
  userId: string
  userName: string
  userEmail: string
  reportedWineIds?: string[]
  valueAnchors?: ValueScoreAnchor[]
  styleOffsets?: StyleQualityOffsetTable
}

function updateWineReview(
  wines: DisplayWineRow[],
  wineId: string,
  review: WineReview | null,
): DisplayWineRow[] {
  return wines.map((wine) =>
    wine.id === wineId || String(wine.id) === wineId
      ? { ...wine, review: review ?? undefined }
      : wine,
  )
}

export function MobileV2WineList({
  wines: initialWines,
  isLoggedIn,
  isAdmin = false,
  userId,
  userName,
  userEmail,
  reportedWineIds = [],
  valueAnchors,
  styleOffsets,
}: MobileV2WineListProps) {
  const { colors, visualStyle } = usePreviewTheme()
  const [wines, setWines] = useState<DisplayWineRow[]>(() =>
    initialWines.map((wine) => withComputedValueScore(wine, valueAnchors, styleOffsets)),
  )
  const reportedWineIdSet = useMemo(() => new Set(reportedWineIds), [reportedWineIds])
  const [filters, setFilters] = useState<WineFilters>(EMPTY_WINE_FILTERS)
  const [searchQuery, setSearchQuery] = useState('')
  const [appliedSearchQuery, setAppliedSearchQuery] = useState('')
  const [primarySort, setPrimarySort] = useState<SortCriterion>({ key: 'value_score', dir: 'desc' })
  const [secondarySort, setSecondarySort] = useState<SortCriterion>({ key: 'none', dir: 'asc' })
  const [shareOpen, setShareOpen] = useState(false)
  const [filtersOffscreen, setFiltersOffscreen] = useState(false)
  const [chromeHeight, setChromeHeight] = useState(120)
  const appliedSearchNormalizedRef = useRef(normalizeSearchText(''))
  const filtersOffscreenRef = useRef(false)
  const filterPanelRef = useRef<HTMLDivElement>(null)
  const chromeRef = useRef<HTMLDivElement>(null)
  const chromeHeightRef = useRef(chromeHeight)
  chromeHeightRef.current = chromeHeight
  const filterOptions = useMemo(() => collectFilterOptions(wines), [wines])
  const priceBounds = useMemo(() => computeListPriceBounds(wines), [wines])
  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters])

  useEffect(() => {
    const delay = searchQuery.trim() === '' ? 0 : SEARCH_APPLY_DEBOUNCE_MS
    const timer = window.setTimeout(() => {
      const normalized = normalizeSearchText(searchQuery)
      if (normalized !== appliedSearchNormalizedRef.current) {
        appliedSearchNormalizedRef.current = normalized
        setFilters(EMPTY_WINE_FILTERS)
      }
      setAppliedSearchQuery((current) => (current === searchQuery ? current : searchQuery))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  useLayoutEffect(() => {
    const chrome = chromeRef.current
    if (!chrome) return

    const syncHeight = () => setChromeHeight(chrome.getBoundingClientRect().height)
    syncHeight()
    const observer = new ResizeObserver(syncHeight)
    observer.observe(chrome)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const panel = filterPanelRef.current
    if (!panel) return

    const syncOffscreen = () => {
      const chromeBottom = chromeRef.current?.getBoundingClientRect().bottom ?? chromeHeight
      const panelRect = panel.getBoundingClientRect()
      const fullyAbove = panelRect.bottom < chromeBottom - 8
      const clearlyBack = panelRect.top < chromeBottom + 48 && panelRect.bottom > chromeBottom + 24

      if (filtersOffscreenRef.current) {
        if (clearlyBack) {
          filtersOffscreenRef.current = false
          setFiltersOffscreen(false)
        }
      } else if (fullyAbove) {
        filtersOffscreenRef.current = true
        setFiltersOffscreen(true)
      }
    }

    syncOffscreen()
    window.addEventListener('scroll', syncOffscreen, { passive: true })
    window.addEventListener('resize', syncOffscreen)
    return () => {
      window.removeEventListener('scroll', syncOffscreen)
      window.removeEventListener('resize', syncOffscreen)
    }
  }, [chromeHeight])

  const searchIndex = useMemo(() => createWineSearchIndex(wines), [wines])

  const filtered = useMemo(
    () => selectWinesForList(wines, appliedSearchQuery, filters, searchIndex, styleOffsets),
    [appliedSearchQuery, filters, searchIndex, styleOffsets, wines],
  )

  const sorted = useMemo(() => {
    if (hasActiveWineSearch(appliedSearchQuery)) return filtered
    return sortWines(filtered, primarySort, secondarySort, styleOffsets)
  }, [appliedSearchQuery, filtered, primarySort, secondarySort, styleOffsets])

  const previewWines = useMemo(
    () => sorted.map((wine) => toPreviewWineCard(wine, valueAnchors, styleOffsets)),
    [sorted, styleOffsets, valueAnchors],
  )

  useEffect(() => {
    if (!hasActiveWineSearch(appliedSearchQuery)) return
    trackEvent('wine_searched', {
      result_count: filtered.length,
      query_length: appliedSearchQuery.trim().length,
    })
  }, [appliedSearchQuery, filtered.length])

  function handleFiltersChange(next: WineFilters) {
    setFilters(next)
    trackEvent('wine_filter_used', {
      active_filter_count: countActiveFilters(next),
      include_unmarked: next.includeUnmarked,
      include_bookmarked: next.includeBookmarked,
      include_buy_again: next.includeBuyAgain,
      include_dont_buy_again: next.includeDontBuyAgain,
      include_hidden: next.includeHidden,
      has_price_max: Boolean(next.priceMax.trim()),
      style_count: next.styles.length,
      grape_count: next.grapes.length,
      region_count: next.regions.length,
      disabled_store_count: next.disabledStores.length,
    })
  }

  function handlePrimarySortChange(next: SortCriterion) {
    setPrimarySort(next)
    trackEvent('wine_sorted', {
      sort_key: next.key,
      sort_dir: next.dir,
    })
  }

  function scrollToFilters() {
    const panel = filterPanelRef.current
    if (!panel) return
    const top = window.scrollY + panel.getBoundingClientRect().top - chromeHeight - 8
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }

  function scrollSearchUnderHeader(input: HTMLElement) {
    const align = (behavior: ScrollBehavior) => {
      const top =
        window.scrollY + input.getBoundingClientRect().top - chromeHeightRef.current - 8
      window.scrollTo({ top: Math.max(0, top), behavior })
    }
    align('smooth')
    // Soft keyboards can shift the viewport after focus; snap once more after it settles.
    window.setTimeout(() => align('auto'), 350)
  }

  const winesById = useMemo(() => {
    const map = new Map<string, WineRow>()
    for (const wine of wines) {
      map.set(String(wine.id), wine)
    }
    return map
  }, [wines])

  const listGapPx = visualStyle === 'trial' ? 20 : 10
  const listResetKey = [
    appliedSearchQuery,
    JSON.stringify(filters),
    primarySort.key,
    primarySort.dir,
    secondarySort.key,
    secondarySort.dir,
  ].join('|')

  const filterSummaryText = useMemo(
    () =>
      buildListStateSummaryParts({
        filters,
        resultCount: previewWines.length,
        storeCount: filterOptions.stores.length,
        stores: filterOptions.stores,
        grapeCount: filterOptions.grapes.length,
        countryCount: filterOptions.countries.length,
        includeMyWines: false,
        searchQuery: appliedSearchQuery,
        activeOnly: true,
      }).join(' · '),
    [
      appliedSearchQuery,
      filterOptions.countries.length,
      filterOptions.grapes.length,
      filterOptions.stores,
      filters,
      previewWines.length,
    ],
  )

  const listBody = (
    <div
      className="mobile-v2 min-h-screen flex flex-col"
      data-mobile-v2=""
      data-visual-style={visualStyle}
      style={{ background: colors.pageBg }}
    >
      <div className="fixed top-0 left-0 right-0 z-50">
        {/* Measured separately so the return-to-filters strip can hide without layout jitter. */}
        <div
          ref={chromeRef}
          style={{
            background: colors.pageBg,
            borderBottom: filtersOffscreen ? undefined : `1px solid ${colors.headerBorder}`,
            boxShadow: filtersOffscreen ? undefined : colors.headerShadow,
          }}
        >
          <header
            style={{
              background: colors.headerBg,
              borderBottom: `1px solid ${colors.headerBorder}`,
            }}
          >
            <div
              className="mx-auto flex items-center justify-between gap-3 px-3 py-3"
              style={{ maxWidth: MOBILE_V2_CONTENT_MAX_WIDTH }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <BrandLogo height={40} />
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <h1
                      className="truncate font-semibold leading-none"
                      style={{
                        color: colors.headerTitle,
                        fontFamily: colors.headingFont,
                        fontSize: 18,
                      }}
                    >
                      WineDiviner: Nairobi
                    </h1>
                    {isAdmin ? <AdminVersionBadge colors={colors} /> : null}
                  </div>
                  <p
                    className="mt-1 truncate leading-snug"
                    style={{ color: colors.headerSub, fontSize: 15 }}
                  >
                    Find Nairobi&apos;s best bottles for your budget
                  </p>
                </div>
              </div>
              <div className="flex flex-shrink-0 items-center">
                <UsageTipsToggle colors={colors} />
              </div>
            </div>
          </header>

          <MobileMyWineMarkToastSlot maxWidth={MOBILE_V2_CONTENT_MAX_WIDTH} />
          {!isLoggedIn ? (
            <MobileLoginPromptToastSlot maxWidth={MOBILE_V2_CONTENT_MAX_WIDTH} />
          ) : null}
        </div>

        {filtersOffscreen ? (
          <div
            className="mx-auto flex flex-col items-center justify-center gap-1 px-3 py-2"
            style={{
              maxWidth: MOBILE_V2_CONTENT_MAX_WIDTH,
              background: colors.pageBg,
              borderBottom: `1px solid ${colors.headerBorder}`,
              boxShadow: colors.headerShadow,
            }}
          >
            <button
              type="button"
              onClick={scrollToFilters}
              className="inline-flex items-center gap-1.5"
              style={{
                height: 30,
                padding: '0 10px',
                fontSize: 15,
                lineHeight: 1.2,
                borderRadius: colors.panelRadius,
                cursor: 'pointer',
                fontFamily: 'var(--font-dm-sans), sans-serif',
                background: activeFilterCount > 0 ? '#ffffff' : colors.buttonBg,
                border: `1px solid ${
                  activeFilterCount > 0 ? colors.accent : colors.buttonBorder
                }`,
                color: colors.summaryStrong,
                whiteSpace: 'nowrap',
              }}
            >
              <SlidersHorizontal size={16} strokeWidth={2} aria-hidden />
              Back up to filters
            </button>
            <p
              className="m-0 w-full min-w-0 truncate text-center"
              title={filterSummaryText}
              style={{
                color: colors.summaryText,
                fontFamily: 'var(--font-dm-sans), sans-serif',
                fontSize: 15,
                lineHeight: 1.2,
              }}
            >
              {filterSummaryText}
            </p>
          </div>
        ) : null}
      </div>

      <div aria-hidden style={{ height: chromeHeight }} />

      <div
        ref={filterPanelRef}
        className="mx-auto w-full px-1.5 pt-3"
        style={{ maxWidth: MOBILE_V2_CONTENT_MAX_WIDTH }}
      >
        <MobileV2Toolbar
          filters={filters}
          onFiltersChange={handleFiltersChange}
          filterOptions={filterOptions}
          primarySort={primarySort}
          onPrimarySortChange={handlePrimarySortChange}
          onSecondarySortChange={setSecondarySort}
          resultCount={previewWines.length}
          priceBounds={priceBounds}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchFocus={scrollSearchUnderHeader}
        />
      </div>

      <main
        className={`mx-auto flex w-full flex-1 flex-col py-5 pr-3 ${isLoggedIn ? 'pl-7' : 'pl-3'}`}
        style={{ maxWidth: MOBILE_V2_CONTENT_MAX_WIDTH, gap: listGapPx }}
      >
        {previewWines.length === 0 ? (
          <p className="text-center py-12" style={{ color: colors.emptyText, fontSize: 15 }}>
            No wines match your search or filters.
          </p>
        ) : (
          <PreviewVirtualWineList
            previewWines={previewWines}
            winesById={winesById}
            isLoggedIn={isLoggedIn}
            isAdmin={isAdmin}
            userId={userId}
            gapPx={listGapPx}
            resetKey={listResetKey}
            reportedWineIds={reportedWineIdSet}
            mobileV2
            onReviewChange={(wineId, review) =>
              setWines((current) => updateWineReview(current, wineId, review))
            }
          />
        )}
      </main>

      <MobileV2ListFooter
        colors={colors}
        filters={filters}
        onFiltersChange={handleFiltersChange}
        isLoggedIn={isLoggedIn}
        userName={userName}
        userEmail={userEmail}
        onShareClick={() => setShareOpen(true)}
      />

      <GettingStartedOnboarding
        filters={filters}
        onFiltersChange={handleFiltersChange}
        styles={filterOptions.styles}
        primarySort={primarySort}
        onPrimarySortChange={handlePrimarySortChange}
        onSecondarySortChange={setSecondarySort}
      />
    </div>
  )

  return (
    <UsageTipsProvider>
      {isLoggedIn ? (
        <MyWineMarkToastProvider
          userId={userId}
          filters={filters}
          onReviewRestored={(wineId, review) =>
            setWines((current) => updateWineReview(current, wineId, review))
          }
        >
          {listBody}
          <ShareListsModal open={shareOpen} onClose={() => setShareOpen(false)} />
        </MyWineMarkToastProvider>
      ) : (
        <LoginPromptToastProvider>{listBody}</LoginPromptToastProvider>
      )}
    </UsageTipsProvider>
  )
}
