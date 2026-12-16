import type { WineReview, WineRow } from '@/components/wine-table'
import { getPreviewSession } from '@/lib/auth/preview-session'
import {
  loadStyleQualityOffsetsOrDefault,
  styleOffsetsToTable,
  type StyleQualityOffsetTable,
} from '@/lib/ratings/quality-rating'
import {
  loadValueScoreAnchorsOrDefault,
  type ValueScoreAnchor,
} from '@/lib/ratings/value-anchors'
import { getMyOpenReportedWineIds } from '@/lib/reports/report-actions'
import { createServerReadClient, fetchAllPaged } from '@/lib/supabase-server'
import { isAdminUserId } from '@/lib/user'

type UserReview = {
  id: string
  wine_id: string
  overall_score: number | null
  value_score: number | null
  wishlist: number | null
  tried_status: number | null
  shortlist: number | null
  hide: boolean | null
  want_to_try: boolean | null
  tasting_notes: string | null
  tasted_on: string | null
}

export type HomeWineListData = {
  isLoggedIn: boolean
  isAdmin: boolean
  userId: string
  userName: string
  userEmail: string
  wines: WineRow[]
  reportedWineIds: string[]
  valueAnchors: ValueScoreAnchor[]
  styleOffsets: StyleQualityOffsetTable
  errorMessage: string | null
}

function attachReviews(wines: WineRow[], reviews: UserReview[]): WineRow[] {
  const reviewsByWineId = new Map(reviews.map((review) => [review.wine_id, review]))

  return wines.map((wine) => {
    const review = reviewsByWineId.get(String(wine.id))
    if (!review) return wine

    return {
      ...wine,
      review: {
        id: review.id,
        overall_score: review.overall_score,
        value_score: review.value_score,
        wishlist: review.wishlist,
        tried_status: review.tried_status,
        shortlist: review.shortlist,
        hide: review.hide ?? null,
        want_to_try: review.want_to_try,
        tasting_notes: review.tasting_notes,
        tasted_on: review.tasted_on,
      } satisfies WineReview,
    }
  })
}

/** Shared wine-list payload for `/` and temporary mobile redesign routes. */
export async function loadHomeWineList(): Promise<HomeWineListData> {
  const session = await getPreviewSession()
  const supabase = createServerReadClient()

  const winesQuery = fetchAllPaged((from, to) =>
    supabase
      .from('wines')
      .select(`
      id,
      producer,
      wine_name,
      vintage,
      country,
      region,
      grape_varieties,
      style,
      vivino_url,
      vivino_rating,
      quality_rating,
      quality_rating_override,
      hosted_image_path,
      image_migration_status,
      editors_pick,
      store_listings!wine_id (
        id,
        current_price_ksh,
        store_product_url,
        in_stock,
        image_url,
        stores (
          id,
          name
        )
      )
    `)
      .eq('vivino_match_confidence', 100)
      .eq('show_on_site', true)
      .order('producer')
      .order('wine_name')
      .range(from, to),
  )

  const reviewsQuery = session.isLoggedIn
    ? fetchAllPaged((from, to) =>
        supabase
          .from('reviews')
          .select(`
          id,
          wine_id,
          overall_score,
          value_score,
          wishlist,
          tried_status,
          shortlist,
          hide,
          want_to_try,
          tasting_notes,
          tasted_on
        `)
          .eq('user_id', session.userId)
          .range(from, to),
      )
    : null

  const [
    { data: wines, error: winesError },
    reviewsResult,
    reportedResult,
    valueAnchors,
    styleOffsetEntries,
  ] = await Promise.all([
    winesQuery,
    reviewsQuery ?? Promise.resolve({ data: [] as UserReview[], error: null }),
    getMyOpenReportedWineIds(),
    loadValueScoreAnchorsOrDefault(supabase),
    loadStyleQualityOffsetsOrDefault(supabase),
  ])

  const styleOffsets = styleOffsetsToTable(styleOffsetEntries)
  const error = winesError ?? reviewsResult.error
  const reviews = (reviewsResult.data ?? []) as UserReview[]
  const reportedWineIds = reportedResult.wineIds

  if (error) {
    return {
      isLoggedIn: session.isLoggedIn,
      isAdmin: false,
      userId: session.userId ?? '',
      userName: session.userName ?? '',
      userEmail: session.userEmail ?? '',
      wines: [],
      reportedWineIds: [],
      valueAnchors,
      styleOffsets,
      errorMessage: error.message,
    }
  }

  const wineRows = session.isLoggedIn
    ? attachReviews((wines ?? []) as WineRow[], reviews)
    : ((wines ?? []) as WineRow[])

  return {
    isLoggedIn: session.isLoggedIn,
    isAdmin: session.isLoggedIn && isAdminUserId(session.userId),
    userId: session.userId ?? '',
    userName: session.userName ?? '',
    userEmail: session.userEmail ?? '',
    wines: wineRows,
    reportedWineIds,
    valueAnchors,
    styleOffsets,
    errorMessage: null,
  }
}
