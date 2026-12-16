'use client'

import { useSyncExternalStore } from 'react'
import { MobileV2WineList } from '@/components/mobile-v2/mobile-v2-wine-list'
import { PreviewWineList } from '@/components/preview/preview-wine-list'
import { MOBILE_VIEWPORT_QUERY } from '@/lib/is-mobile-user-agent'
import type { StyleQualityOffsetTable } from '@/lib/ratings/quality-rating'
import type { ValueScoreAnchor } from '@/lib/ratings/value-anchors'
import type { WineRow } from '@/components/wine-table'

type HomeWineExperienceProps = {
  wines: WineRow[]
  isLoggedIn: boolean
  isAdmin?: boolean
  userId: string
  userName: string
  userEmail: string
  reportedWineIds?: string[]
  valueAnchors?: ValueScoreAnchor[]
  styleOffsets?: StyleQualityOffsetTable
  /** SSR hint from User-Agent so the first paint matches the device class. */
  initialIsMobile: boolean
}

function subscribeMobileViewport(onStoreChange: () => void) {
  const media = window.matchMedia(MOBILE_VIEWPORT_QUERY)
  media.addEventListener('change', onStoreChange)
  return () => media.removeEventListener('change', onStoreChange)
}

function getMobileViewportSnapshot() {
  return window.matchMedia(MOBILE_VIEWPORT_QUERY).matches
}

/**
 * `/` wine list: mobile-v2 below the `sm` breakpoint, desktop PreviewWineList above.
 */
export function HomeWineExperience({
  initialIsMobile,
  ...listProps
}: HomeWineExperienceProps) {
  const isMobile = useSyncExternalStore(
    subscribeMobileViewport,
    getMobileViewportSnapshot,
    () => initialIsMobile,
  )

  if (isMobile) {
    return <MobileV2WineList {...listProps} />
  }

  return <PreviewWineList {...listProps} />
}
