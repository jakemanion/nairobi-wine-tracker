'use client'

import { MyWinesFilterBar } from '@/components/preview/preview-toolbar-quick-filters'
import type { PreviewColors } from '@/lib/preview/preview-colors'
import type { WineFilters } from '@/lib/wine-filters'

type MobileV2ListFooterProps = {
  colors: PreviewColors
  filters: WineFilters
  onFiltersChange: (filters: WineFilters) => void
  isLoggedIn: boolean
}

/** Always-visible mobile footer (no `sm:hidden`) for the v2 redesign route. */
export function MobileV2ListFooter({
  colors,
  filters,
  onFiltersChange,
  isLoggedIn,
}: MobileV2ListFooterProps) {
  if (!isLoggedIn) return null

  return (
    <div>
      <div className="h-[5.5rem] shrink-0" aria-hidden />
      <footer
        className="fixed bottom-0 left-0 right-0 z-40"
        style={{
          background: colors.headerBg,
          borderTop: `1px solid ${colors.headerBorder}`,
          boxShadow: '0 -4px 16px rgba(0,0,0,0.12)',
        }}
      >
        <div className="mx-auto pt-1.5">
          <MyWinesFilterBar
            colors={colors}
            filters={filters}
            onFiltersChange={onFiltersChange}
            showLabels
          />
        </div>
      </footer>
    </div>
  )
}
