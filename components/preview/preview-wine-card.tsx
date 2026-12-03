'use client'

import { useEffect, useRef, useState } from 'react'
import { ExternalLink, EyeOff, Grape, MapPin, NotebookPen, Pencil, Star, ThumbsUp } from 'lucide-react'
import type { WineReview } from '@/components/wine-table'
import { LoggedOutLoginPromptOverlay } from '@/components/preview/logged-out-login-prompt'
import { PreviewBottleImage } from '@/components/preview/preview-bottle-image'
import { ReportErrorButton } from '@/components/preview/report-error-button'
import {
  getCardBorderColor,
  getReviewPanelStyle,
  getReviewPanelTint,
  getTrialReviewControlStyle,
  PreviewWishlistPicker,
  TRIAL_REVIEW_BUTTON_RADIUS,
} from '@/components/preview/preview-wishlist-picker'
import { InstantTooltip } from '@/components/preview/instant-tooltip'
import { PreviewShortlistButton } from '@/components/preview/preview-shortlist-button'
import { PreviewTriedStatusPicker } from '@/components/preview/preview-tried-status-picker'
import { useNotifyMyWineMark } from '@/components/preview/my-wine-mark-toast'
import { ReviewOnTick } from '@/components/preview/review-on-tick'
import { UsageTipTarget } from '@/components/preview/usage-tip-target'
import { usePreviewTheme } from '@/components/preview/preview-theme-context'
import {
  styleRibbonStyle,
  lowestPrice,
  type PreviewWineCardData,
} from '@/lib/preview/wine-card-model'
import {
  BRAND_GREEN,
  getReviewPanelTextColors,
  REVIEW_PANEL_WIDTH,
  type PanelTint,
  type PreviewColors,
  type PreviewVisualStyle,
} from '@/lib/preview/preview-colors'
import { formatStarRating } from '@/lib/ratings/quality-rating'
import { valueScoreToStarRating } from '@/lib/ratings/value-star-rating'
import { trackEvent } from '@/lib/analytics'
import { saveReviewField } from '@/lib/reviews'
import type { WishlistValue, TriedStatusValue } from '@/lib/reviews'

type PreviewWineCardProps = {
  wine: PreviewWineCardData
  isLoggedIn: boolean
  isAdmin?: boolean
  userId: string
  review?: WineReview | null
  onReviewChange: (review: WineReview | null) => void
  imagePriority?: boolean
  /** True when the current user already has an open report for this wine. */
  hasOpenReport?: boolean
  /**
   * Mobile-v2 redesign: larger my-wine icons, no notes toggle,
   * notes field always visible when logged in.
   */
  mobileV2?: boolean
}

function normalizeTriedStatus(value: number | null | undefined): TriedStatusValue {
  if (value === 1) return 1
  if (value === 2 || value === 3) return 2
  return null
}

function normalizeWishlist(value: number | null | undefined): WishlistValue {
  if (value != null && value >= 1) return 1
  if (value === 0) return 0
  return null
}

function buildOptimisticReview(
  review: WineReview | null | undefined,
  patch: Partial<WineReview>,
): WineReview {
  return {
    id: review?.id ?? 'pending',
    overall_score: patch.overall_score !== undefined ? patch.overall_score : (review?.overall_score ?? null),
    value_score: review?.value_score ?? null,
    wishlist: patch.wishlist !== undefined ? patch.wishlist : (review?.wishlist ?? null),
    tried_status: patch.tried_status !== undefined ? patch.tried_status : (review?.tried_status ?? null),
    shortlist: patch.shortlist !== undefined ? patch.shortlist : (review?.shortlist ?? null),
    hide: patch.hide !== undefined ? patch.hide : (review?.hide ?? null),
    want_to_try: review?.want_to_try ?? null,
    tried: review?.tried ?? null,
    would_buy_again: review?.would_buy_again ?? null,
    tasting_notes:
      patch.tasting_notes !== undefined ? patch.tasting_notes : (review?.tasting_notes ?? null),
    tasted_on: review?.tasted_on ?? null,
  }
}

function formatPrice(value: number): string {
  return value.toLocaleString('en-KE', { maximumFractionDigits: 0 })
}

const STAR_SLOT_SIZE = 9
const EMPTY_STAR_COLOR = '#D2D2DC'
const RATING_CIRCLE_SIZE = 32
const RATING_CIRCLE_STAR_SIZE = 23
const RATING_CIRCLE_BORDER = '2px solid #FFFFFF'

type RatingCircleStyle = {
  background: string
  border: string
  boxShadow: string
  textColor: string
  fillColor: string
}

function ratingTierColor(stars: number | null): string {
  if (stars == null) return '#D2D2DC'
  if (stars >= 5) return '#6DB86A'
  if (stars >= 4) return '#A8B85C'
  if (stars >= 3) return '#D4C05A'
  if (stars >= 2) return '#D49858'
  return '#D66A6A'
}

function ratingCircleStyle(stars: number | null): RatingCircleStyle {
  const fillColor = ratingTierColor(stars)
  const textColor = '#1A1814'

  return {
    background: fillColor,
    border: RATING_CIRCLE_BORDER,
    boxShadow: '0 1px 2px rgba(26, 24, 20, 0.16)',
    textColor,
    fillColor,
  }
}

function starFillAmount(rating: number, index: number): number {
  const remainder = rating - index
  if (remainder >= 1) return 1
  if (remainder <= 0) return 0
  return Math.round(remainder * 4) / 4
}

function FractionalStar({
  fill,
  filledColor,
}: {
  fill: number
  filledColor: string
}) {
  const clamped = Math.min(1, Math.max(0, fill))

  return (
    <span
      className="relative inline-block flex-shrink-0"
      style={{ width: STAR_SLOT_SIZE, height: STAR_SLOT_SIZE }}
      aria-hidden
    >
      <Star
        size={STAR_SLOT_SIZE}
        strokeWidth={1.2}
        className="absolute inset-0"
        style={{ color: EMPTY_STAR_COLOR, fill: 'none' }}
      />
      {clamped > 0 ? (
        <span
          className="absolute inset-0 overflow-hidden"
          style={{ width: `${clamped * 100}%` }}
        >
          <Star
            size={STAR_SLOT_SIZE}
            strokeWidth={0}
            style={{ color: filledColor, fill: filledColor }}
          />
        </span>
      ) : null}
    </span>
  )
}

function StarRatingMeter({
  starRating,
  label,
  emptyLabel = 'No rating',
  showTitle = true,
  mobileV2 = false,
}: {
  starRating: number | null
  label: string
  emptyLabel?: string
  showTitle?: boolean
  mobileV2?: boolean
}) {
  const ratingLabel = starRating != null ? formatStarRating(starRating) : '–'
  const circle = ratingCircleStyle(starRating)
  const titleText = starRating != null ? `${label}: ${ratingLabel} stars` : emptyLabel

  return (
    <div
      className="flex flex-row items-center"
      title={showTitle ? titleText : undefined}
      role="img"
      aria-label={
        starRating != null ? `${label} ${ratingLabel} out of 5 stars` : `${label}: ${emptyLabel}`
      }
    >
      <div
        className="relative z-10 flex items-center justify-center rounded-full flex-shrink-0 max-sm:-mr-[4.5px] sm:-mr-1.5"
        style={{
          width: RATING_CIRCLE_SIZE,
          height: RATING_CIRCLE_SIZE,
          background: circle.background,
          border: circle.border,
          boxShadow: circle.boxShadow,
        }}
        aria-hidden={starRating == null}
      >
        <Star
          size={RATING_CIRCLE_STAR_SIZE}
          strokeWidth={0}
          className="absolute"
          style={{ color: '#FFFFFF', fill: '#FFFFFF', opacity: 0.33 }}
          aria-hidden
        />
        <span
          className="relative tabular-nums font-bold leading-none"
          style={{
            color: circle.textColor,
            fontFamily: 'var(--font-dm-sans), sans-serif',
            fontSize: mobileV2
              ? 13
              : ratingLabel.length > 3
                ? 9
                : ratingLabel.length > 2
                  ? 11
                  : 12,
            letterSpacing: '-0.03em',
          }}
        >
          {ratingLabel}
        </span>
      </div>
      <div
        className="flex flex-col items-center max-sm:gap-px max-sm:px-[4.5px] max-sm:pt-[1.5px] max-sm:pb-[3px] sm:gap-0.5 sm:px-1.5 sm:pt-0.5 sm:pb-1"
        style={{
          background: '#FFFFFF',
          border: '1px solid #E8E8F0',
          borderRadius: 5,
          boxShadow: '0 1px 2px rgba(26, 24, 20, 0.06)',
        }}
      >
        <div className="flex items-center gap-px max-sm:h-3 sm:h-4">
          {[0, 1, 2, 3, 4].map((index) => (
            <FractionalStar
              key={index}
              fill={starRating != null ? starFillAmount(starRating, index) : 0}
              filledColor={circle.fillColor}
            />
          ))}
        </div>
        <span
          className={
            mobileV2
              ? 'mobile-v2-micro font-semibold uppercase tracking-[0.06em] leading-none'
              : 'text-[8px] font-semibold uppercase tracking-[0.06em] leading-none'
          }
          style={{
            color: circle.textColor,
            fontFamily: 'var(--font-dm-sans), sans-serif',
            ...(mobileV2 ? { fontSize: 13 } : null),
          }}
        >
          {label}
        </span>
      </div>
    </div>
  )
}

function WineStarRating({
  vivinoRating,
  qualityRating,
  vivinoUrl,
  valueScore,
  mutedColor,
  editorsPick = false,
  mobileV2 = false,
}: {
  vivinoRating: number | null
  qualityRating: number | null
  vivinoUrl: string | null
  valueScore: number | null
  mutedColor: string
  editorsPick?: boolean
  /** Mobile-v2: Vivino sits to the right of the star meters as score + label. */
  mobileV2?: boolean
}) {
  const qualityStars = qualityRating
  const valueStars = valueScoreToStarRating(valueScore)
  const hasVivino = vivinoRating != null
  const vivinoLabel = hasVivino ? `${vivinoRating.toFixed(1)} on Vivino` : 'Vivino'
  const vivinoScore = hasVivino ? vivinoRating!.toFixed(1) : '–'

  const vivinoLine = mobileV2 ? (
    <span
      className="mobile-v2-micro inline-flex flex-col items-center justify-center gap-0.5 font-medium leading-none text-center"
      style={{
        color: mutedColor,
        fontFamily: 'var(--font-dm-sans), sans-serif',
        fontSize: 13,
      }}
    >
      <span className="tabular-nums font-semibold">{vivinoScore}</span>
      <span>Vivino</span>
    </span>
  ) : (
    <span
      className="inline-flex items-center gap-0.5 text-[9px] font-medium leading-tight underline-offset-2 sm:leading-none"
      style={{ color: mutedColor, fontFamily: 'var(--font-dm-sans), sans-serif' }}
    >
      <span className="text-center sm:hidden">
        {hasVivino ? (
          <>
            {vivinoRating!.toFixed(1)} on
            <br />
            Vivino
          </>
        ) : (
          'Vivino'
        )}
      </span>
      <span className="hidden sm:inline">{vivinoLabel}</span>
      {vivinoUrl ? (
        <ExternalLink className="hidden sm:block w-2.5 h-2.5 flex-shrink-0" aria-hidden />
      ) : null}
    </span>
  )

  const vivinoBlock = vivinoUrl ? (
    <a
      href={vivinoUrl}
      target="_blank"
      rel="noreferrer"
      className={`no-underline text-inherit hover:underline ${mobileV2 ? '' : 'sm:mt-1.5'}`}
      title="View on Vivino"
      aria-label={hasVivino ? `${vivinoRating!.toFixed(1)} on Vivino` : 'View on Vivino'}
    >
      {vivinoLine}
    </a>
  ) : hasVivino || mobileV2 ? (
    <div className={mobileV2 ? undefined : 'sm:mt-1.5'}>{vivinoLine}</div>
  ) : null

  return (
    <div className="flex w-full flex-col items-stretch gap-1 flex-shrink-0 sm:w-auto sm:pt-0.5">
      {editorsPick ? (
        <div
          className="flex w-full items-center justify-center gap-1 rounded-md px-1.5 py-1"
          style={{
            background: BRAND_GREEN,
            color: '#FFFFFF',
            fontFamily: 'var(--font-dm-sans), sans-serif',
            fontSize: mobileV2 ? 15 : 9,
            fontWeight: 700,
            letterSpacing: '0.06em',
            lineHeight: 1,
          }}
          aria-label="Our pick"
        >
          <ThumbsUp
            size={11}
            strokeWidth={2}
            fill="currentColor"
            className="fill-current -translate-y-px"
            aria-hidden
          />
          OUR PICK
        </div>
      ) : null}
      <div
        className={
          mobileV2
            ? 'flex w-full flex-row flex-nowrap items-center justify-center gap-1'
            : 'flex w-full flex-row flex-nowrap items-center justify-center gap-1 sm:flex-col sm:items-center sm:justify-start sm:gap-0'
        }
      >
        <InstantTooltip label="This wine's value based on its quality and price">
          <div className="sm:mb-1.5">
            <StarRatingMeter
              starRating={valueStars}
              label="Value"
              emptyLabel="No value score"
              showTitle={false}
              mobileV2={mobileV2}
            />
          </div>
        </InstantTooltip>
        <InstantTooltip label="Quality ratings are derived from trusted external data and reviews">
          <div>
            <StarRatingMeter
              starRating={qualityStars}
              label="Quality"
              emptyLabel="No rating"
              showTitle={false}
              mobileV2={mobileV2}
            />
          </div>
        </InstantTooltip>
        {vivinoBlock}
      </div>
    </div>
  )
}

function CardStatusLabel({
  text,
  background,
  color,
}: {
  text: string
  background: string
  color: string
}) {
  return (
    <div
      className="flex items-center justify-center"
      style={{
        background,
        color,
        borderRadius: '6px 0 0 6px',
        padding: '8px 5px',
        boxShadow: '0 1px 4px rgba(26, 24, 20, 0.16)',
      }}
    >
      <span
        className="text-[9px] font-bold uppercase leading-none whitespace-nowrap"
        style={{
          writingMode: 'vertical-rl',
          transform: 'rotate(180deg)',
          letterSpacing: '0.14em',
          fontFamily: 'var(--font-dm-sans), sans-serif',
        }}
      >
        {text}
      </span>
    </div>
  )
}

function HideButton({
  active,
  saving,
  panelLabelColor,
  panelTint,
  colors,
  visualStyle,
  showLabel = true,
  compact = false,
  compactScale = 1,
  onClick,
}: {
  active: boolean
  saving: boolean
  panelLabelColor: string
  panelTint: PanelTint
  colors: PreviewColors
  visualStyle: PreviewVisualStyle
  showLabel?: boolean
  compact?: boolean
  compactScale?: number
  onClick: () => void
}) {
  const trial = visualStyle === 'trial'
  const trialStyle = trial ? getTrialReviewControlStyle(panelTint, 'hide', active) : null
  const unmarkedEyeIcon = '#B6B6BE'
  const borderColor = trialStyle ? trialStyle.border : active ? '#5A3030' : colors.controlIdleBorder
  const bgColor = trialStyle ? trialStyle.bg : active ? '#2A1C1C' : colors.controlIdleBg
  const iconColor =
    panelTint === 'none'
      ? unmarkedEyeIcon
      : active
        ? trialStyle
          ? trialStyle.icon
          : '#F08080'
        : trialStyle
          ? trialStyle.icon
          : colors.controlIdleIcon
  const iconFilled = trialStyle ? trialStyle.filled : false
  const scale = compact ? Math.max(1, compactScale) : 1
  const buttonSize = compact ? 20 * scale : 40
  const iconSize = compact ? 12 * scale : 24

  return (
    <div
      className={`flex flex-col items-center flex-shrink-0 m-0 p-0 ${showLabel ? 'gap-1' : 'gap-0'}`}
    >
      {showLabel ? (
        <p
          className="m-0 p-0 text-[8px] uppercase tracking-wider leading-none text-center whitespace-nowrap"
          style={{ color: panelLabelColor, fontFamily: 'var(--font-dm-sans), sans-serif' }}
        >
          IGNORE
        </p>
      ) : null}
      <InstantTooltip label={active ? 'Show wine again' : 'Hide this wine'}>
        <button
          type="button"
          aria-label={active ? 'Show wine again' : 'Hide this wine'}
          aria-pressed={active}
          disabled={saving}
          className="relative flex items-center justify-center transition-all hover:scale-105 flex-shrink-0 m-0"
          style={{
            width: buttonSize,
            height: buttonSize,
            border: `${trial ? 1 : compact ? 1 : 2}px solid ${borderColor}`,
            background: bgColor,
            color: iconColor,
            borderRadius: trial
              ? compact
                ? '5px'
                : TRIAL_REVIEW_BUTTON_RADIUS
              : colors.buttonRadius,
            boxShadow: trial || compact ? 'none' : colors.controlShadow,
            opacity: saving ? 0.5 : 1,
            cursor: saving ? 'wait' : 'pointer',
          }}
          onClick={onClick}
        >
          <EyeOff
            size={iconSize}
            strokeWidth={2}
            fill={iconFilled ? 'currentColor' : 'none'}
            className={iconFilled ? 'fill-current' : undefined}
            style={{ color: iconColor }}
          />
          {active ? <ReviewOnTick colors={colors} accentColor={iconColor} /> : null}
        </button>
      </InstantTooltip>
    </div>
  )
}

function NotesToggleButton({
  open,
  hasNote,
  panelTint,
  colors,
  visualStyle,
  onClick,
}: {
  open: boolean
  hasNote: boolean
  panelTint: PanelTint
  colors: PreviewColors
  visualStyle: PreviewVisualStyle
  onClick: () => void
}) {
  const trial = visualStyle === 'trial'
  const trialStyle = trial ? getTrialReviewControlStyle(panelTint, 'bookmark', false) : null
  const borderColor = open
    ? colors.accent
    : trialStyle
      ? trialStyle.border
      : colors.controlIdleBorder
  const bgColor = open
    ? colors.controlIdleBg
    : trialStyle
      ? trialStyle.bg
      : colors.controlIdleBg
  const iconColor = trialStyle ? trialStyle.icon : colors.controlIdleIcon

  return (
    <InstantTooltip label={open ? 'Hide notes' : hasNote ? 'Edit notes' : 'Add notes'}>
      <button
        type="button"
        aria-label={open ? 'Hide notes' : hasNote ? 'Edit notes' : 'Add notes'}
        aria-pressed={open}
        className="relative flex items-center justify-center transition-all hover:scale-105 flex-shrink-0 m-0"
        style={{
          width: 20,
          height: 20,
          border: `1px solid ${borderColor}`,
          background: bgColor,
          color: iconColor,
          borderRadius: trial ? '5px' : colors.buttonRadius,
          boxShadow: 'none',
          cursor: 'pointer',
        }}
        onClick={onClick}
      >
        <NotebookPen size={12} strokeWidth={2} style={{ color: iconColor }} />
        {hasNote ? <ReviewOnTick colors={colors} accentColor={iconColor} /> : null}
      </button>
    </InstantTooltip>
  )
}

function wineNameHref(wine: PreviewWineCardData): string | null {
  if (wine.vivinoUrl) return wine.vivinoUrl
  const min = lowestPrice(wine.prices)
  if (min == null) return null
  const cheapestWithUrl = wine.prices.find((listing) => listing.price === min && listing.url)
  if (cheapestWithUrl?.url) return cheapestWithUrl.url
  return wine.prices.find((listing) => listing.url)?.url ?? null
}

function useNearViewport(enabledImmediately: boolean) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [near, setNear] = useState(enabledImmediately)

  useEffect(() => {
    if (near) return
    const node = ref.current
    if (!node) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setNear(true)
          observer.disconnect()
        }
      },
      { rootMargin: '120px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [near])

  return { ref, near }
}

export function PreviewWineCard({
  wine,
  isLoggedIn,
  isAdmin = false,
  userId,
  review,
  onReviewChange,
  imagePriority = false,
  hasOpenReport = false,
  mobileV2 = false,
}: PreviewWineCardProps) {
  const { colors, mode, visualStyle } = usePreviewTheme()
  const notifyMark = useNotifyMyWineMark()
  const { ref: cardRef, near: interactiveReady } = useNearViewport(imagePriority)
  const wineMarkName = `${wine.producer} ${wine.name}`.trim() || wine.name
  const wishlist = normalizeWishlist(review?.wishlist)
  const triedStatus = normalizeTriedStatus(review?.tried_status)
  const shortlisted = review?.shortlist === 1
  const isHidden = review?.hide === true
  const isDimmed = triedStatus === 2 || isHidden
  const minPrice = lowestPrice(wine.prices)
  const nameHref = wineNameHref(wine)
  const ribbon = styleRibbonStyle(wine.style)
  const panelTint = getReviewPanelTint(shortlisted, triedStatus === 1, wishlist === 1, visualStyle)
  const panelText = getReviewPanelTextColors(mode, panelTint, visualStyle)
  const cardBorderColor = getCardBorderColor(panelTint, mode, visualStyle)
  const cardBorderStyle =
    visualStyle === 'trial'
      ? {
          border: `1px solid ${cardBorderColor ?? colors.cardBorder}`,
          ...(cardBorderColor ? { borderLeft: `3px solid ${cardBorderColor}` } : {}),
        }
      : {
          border: cardBorderColor
            ? `3px solid ${cardBorderColor}`
            : `1px solid ${colors.cardBorder}`,
        }
  const infoOnDark = colors.infoOnDark
  const infoProducer = colors.producer
  const infoWineName = infoOnDark ? '#F5F2EC' : colors.wineName
  const infoMuted = infoOnDark ? '#C8C4D0' : visualStyle === 'trial' ? '#BCBCCE' : colors.muted
  const bookmarkBorder = getCardBorderColor('wishlist', mode, visualStyle)
  const buyAgainBorder = getCardBorderColor('thumbsUp', mode, visualStyle)
  const unmarkedReviewBg =
    (getReviewPanelStyle('none', mode, visualStyle).background as string | undefined) ?? '#F7F7FC'
  const mutedStatusTabColor = getReviewPanelTextColors(mode, 'none', visualStyle).label
  const mutedStatusTab = (key: string, text: string) => ({
    key,
    text,
    background: unmarkedReviewBg,
    color: mutedStatusTabColor,
  })
  const statusLabels = [
    triedStatus === 2
      ? mutedStatusTab('dont-buy', "DON'T BUY")
      : isHidden
        ? mutedStatusTab('hidden', 'HIDDEN')
        : triedStatus === 1 && buyAgainBorder
          ? { key: 'buy-again', text: 'Buy again', background: buyAgainBorder, color: '#3A2808' }
          : wishlist === 1 && bookmarkBorder
            ? { key: 'bookmarked', text: 'Bookmarked', background: bookmarkBorder, color: '#FFFFFF' }
            : null,
  ].filter((label): label is NonNullable<typeof label> => label != null)
  const infoGrapeBg = infoOnDark ? 'rgba(255,255,255,0.08)' : colors.grapeBg
  const infoGrapeBorder = infoOnDark ? 'rgba(255,255,255,0.12)' : colors.grapeBorder
  const infoGrapeText = infoOnDark ? '#E8E4DC' : colors.grapeText
  const priceAmountColor = colors.priceAmount
  const reviewPanelStyle = getReviewPanelStyle(panelTint, mode, visualStyle)
  // Drop trial's desktop left stroke; mobile rail and classic panels set their own dividers.
  const { borderLeft: _reviewPanelBorderLeft, ...reviewPanelSurface } = reviewPanelStyle

  const [notesDraft, setNotesDraft] = useState(review?.tasting_notes ?? '')
  const [savingNotes, setSavingNotes] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const notesInputRef = useRef<HTMLInputElement>(null)
  const hasNote = Boolean(notesDraft.trim() || review?.tasting_notes?.trim())
  const showMobileNotes = mobileV2 ? isLoggedIn : notesOpen || hasNote
  const actionScale = mobileV2 ? 1.8 : 1
  const [savingHide, setSavingHide] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const notesDirtyRef = useRef(false)

  useEffect(() => {
    if (!notesDirtyRef.current) {
      setNotesDraft(review?.tasting_notes ?? '')
    }
  }, [review?.tasting_notes])

  async function saveNotes() {
    if (!isLoggedIn) return
    notesDirtyRef.current = false
    const next = notesDraft.trim() || null
    const stored = review?.tasting_notes?.trim() || null
    if (next === stored) return

    const previousReview = review ?? null
    const optimisticReview = buildOptimisticReview(review, { tasting_notes: next })

    setSavingNotes(true)
    setError(null)
    onReviewChange(optimisticReview)

    const result = await saveReviewField({
      userId,
      wineId: wine.id,
      reviewId: review?.id,
      field: 'tasting_notes',
      value: next,
    })

    setSavingNotes(false)

    if (result.error || !result.review) {
      onReviewChange(previousReview)
      setError(result.error ?? 'Failed to save notes.')
      return
    }

    onReviewChange(result.review)
    setNotesDraft(result.review.tasting_notes ?? '')
    if (next) {
      trackEvent('wine_review_submitted', {
        wine_id: wine.id,
        action: stored ? 'updated' : 'created',
      })
    }
  }

  async function toggleHide() {
    if (!isLoggedIn) return
    const next = !isHidden
    const previousReview = review ?? null
    const optimisticReview = buildOptimisticReview(review, { hide: next })

    setSavingHide(true)
    setError(null)
    onReviewChange(optimisticReview)

    const result = await saveReviewField({
      userId,
      wineId: wine.id,
      reviewId: review?.id,
      field: 'hide',
      value: next,
    })

    setSavingHide(false)

    if (result.error || !result.review) {
      onReviewChange(previousReview)
      setError(result.error ?? 'Failed to update hide.')
      return
    }

    onReviewChange(result.review)
    notifyMark({
      wineId: wine.id,
      wineName: wineMarkName,
      previousReview,
      nextReview: result.review,
      markingLabel: next ? 'Ignored' : undefined,
    })
  }

  return (
    <div
      ref={cardRef}
      className="relative transition-opacity duration-300"
      style={{ opacity: isDimmed ? 0.4 : 1 }}
    >
      {statusLabels.length > 0 ? (
        <div
          className="absolute top-1/2 z-20 flex flex-col gap-1 pointer-events-none"
          style={{ left: 0, transform: 'translate(calc(-100% + 3px), -50%)' }}
        >
          {statusLabels.map((label) => (
            <CardStatusLabel
              key={label.key}
              text={label.text}
              background={label.background}
              color={label.color}
            />
          ))}
        </div>
      ) : null}

    <div
      className="relative flex flex-row items-stretch overflow-hidden"
      style={{
        background: colors.cardBg,
        ...cardBorderStyle,
        borderRadius: colors.cardRadius,
        boxShadow: isDimmed ? 'none' : colors.cardShadow,
      }}
    >
      {ribbon ? (
        <div
          className="absolute top-0 left-0 z-10 pointer-events-none"
          style={{
            background: ribbon.background,
            color: ribbon.color,
            fontSize: mobileV2 ? 13 : 9,
            fontWeight: 600,
            lineHeight: 1.2,
            padding: mobileV2 ? '3px 4px' : '3px 7px',
            borderBottomRightRadius: 8,
            fontFamily: 'var(--font-dm-sans), sans-serif',
            letterSpacing: '0.02em',
            boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
            // Match bottle image column (w-14 = 56px) so long labels wrap in-place.
            ...(mobileV2
              ? {
                  maxWidth: 56,
                  width: 'max-content',
                  boxSizing: 'border-box',
                  whiteSpace: 'normal',
                  overflowWrap: 'anywhere',
                  textAlign: 'center',
                }
              : null),
          }}
        >
          {ribbon.label}
        </div>
      ) : null}

      {/* Mobile: image | (ratings + info) | review rail. Desktop: contents so columns sit side by side. */}
      <div className="flex min-w-0 flex-1 flex-col sm:contents">
        <div className="flex min-w-0 flex-1 items-stretch sm:contents">
          <div
            className="w-14 sm:w-[96px] flex-shrink-0 self-stretch relative sm:min-h-[112px]"
            style={{ background: colors.imageColumnBg }}
          >
            <PreviewBottleImage
              src={wine.image}
              alt={wine.name}
              priority={imagePriority}
            />
            {mobileV2 ? (
              <div className="absolute bottom-1 left-1 z-10">
                <ReportErrorButton
                  wineId={wine.id}
                  wineLabel={`${wine.producer} ${wine.name}`.trim()}
                  alreadyReported={hasOpenReport}
                  scale={1.25}
                  iconOnly
                />
              </div>
            ) : null}
          </div>

          <div
            className={`flex-1 min-w-0 pr-2 py-[5px] flex flex-col gap-1.5 relative sm:py-2.5 sm:pr-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2.5 ${
              mobileV2 ? 'pl-1' : 'pl-0'
            } ${visualStyle === 'trial' ? '' : 'sm:border-r'}`}
            style={{
              background: colors.wineInfoBg,
              boxShadow: colors.wineInfoSheen,
              ...(visualStyle === 'trial' ? {} : { borderColor: colors.infoBorder }),
            }}
          >
          {/* Mobile: flag bottom-right (production). Desktop: report + edit top-right.
              Mobile-v2 flag sits on the bottle image instead. */}
          {mobileV2 ? null : (
            <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1 sm:top-2 sm:bottom-auto">
              <ReportErrorButton
                wineId={wine.id}
                wineLabel={`${wine.producer} ${wine.name}`.trim()}
                alreadyReported={hasOpenReport}
              />
              {isAdmin ? (
                <InstantTooltip label="Edit in admin">
                  <a
                    href={`/admin?wine=${encodeURIComponent(wine.id)}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Edit ${wine.name} in admin`}
                    className="hidden sm:inline-flex items-center gap-1 no-underline"
                    style={{
                      height: 18,
                      padding: '0 6px',
                      borderRadius: colors.panelRadius,
                      background: colors.buttonBg,
                      border: `1px solid ${colors.buttonBorder}`,
                      color: colors.buttonText,
                      fontFamily: 'var(--font-dm-sans), sans-serif',
                      fontSize: 10,
                      lineHeight: 1,
                    }}
                  >
                    <Pencil size={10} strokeWidth={2} aria-hidden />
                    Edit
                  </a>
                </InstantTooltip>
              ) : null}
            </div>
          )}

          {/* Row 1 on mobile: ratings. Column on desktop. */}
          <WineStarRating
            vivinoRating={wine.vivinoRating}
            qualityRating={wine.qualityRating}
            vivinoUrl={wine.vivinoUrl}
            valueScore={wine.valueScore}
            mutedColor={infoMuted}
            editorsPick={wine.editorsPick}
            mobileV2={mobileV2}
          />

          {/* Row 2 on mobile: wine info. Report/edit float top-right without reserving layout space. */}
          <div
            className="flex min-w-0 flex-1 flex-col gap-[4.5px] pt-0.5 sm:gap-1.5"
            style={{ minWidth: 0 }}
          >
            <p
              className={
                mobileV2
                  ? 'mobile-v2-micro font-semibold uppercase tracking-[0.14em] leading-none'
                  : 'text-[8px] font-semibold uppercase tracking-[0.14em] leading-none sm:text-[9px]'
              }
              style={{
                color: infoProducer,
                fontFamily: 'var(--font-dm-sans), sans-serif',
                ...(mobileV2 ? { fontSize: 13 } : null),
              }}
            >
              {wine.producer}
            </p>
            <h3
              className={
                mobileV2
                  ? 'mobile-v2-wine-title font-semibold leading-snug'
                  : 'text-[11px] font-semibold leading-snug sm:text-sm'
              }
              style={{
                color: infoWineName,
                fontFamily: colors.headingFont,
                ...(mobileV2 ? { fontSize: 18 } : null),
              }}
            >
              {nameHref ? (
                <a
                  href={nameHref}
                  target="_blank"
                  rel="noreferrer"
                  className="no-underline hover:underline underline-offset-2"
                  style={{ color: 'inherit' }}
                  title={wine.vivinoUrl ? 'View on Vivino' : 'View cheapest store listing'}
                  onClick={() => {
                    if (!wine.vivinoUrl) {
                      trackEvent('outbound_retailer_link_clicked', {
                        wine_id: wine.id,
                        source: 'wine_name',
                      })
                    }
                  }}
                >
                  {wine.name}
                </a>
              ) : (
                wine.name
              )}
            </h3>

            {/* Mobile: country + grapes on one line; vintage/region hidden. */}
            {wine.country || wine.grapes.length > 0 ? (
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 sm:hidden">
                {wine.country ? (
                  <div className="flex min-w-0 items-center gap-1">
                    <MapPin className="h-3 w-3 flex-shrink-0" style={{ color: infoMuted }} />
                    <span
                      className="truncate text-[11px]"
                      style={{ color: infoMuted, fontFamily: 'var(--font-dm-sans), sans-serif' }}
                    >
                      {wine.country}
                    </span>
                  </div>
                ) : null}
                {wine.grapes.length > 0 ? (
                  <div className="flex min-w-0 items-center gap-1">
                    <Grape className="h-3 w-3 flex-shrink-0" style={{ color: infoMuted }} />
                    <span
                      className="truncate text-[11px]"
                      style={{ color: infoMuted, fontFamily: 'var(--font-dm-sans), sans-serif' }}
                    >
                      {wine.grapes.join(' · ')}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Desktop: vintage + location, then grape chips. */}
            {[wine.vintage, wine.region, wine.country].some(Boolean) ? (
              <div className="hidden items-center gap-1 sm:flex">
                <MapPin className="w-3 h-3 flex-shrink-0" style={{ color: infoMuted }} />
                <span
                  className="truncate text-[11px]"
                  style={{ color: infoMuted, fontFamily: 'var(--font-dm-sans), sans-serif' }}
                >
                  {[wine.vintage, wine.region, wine.country].filter(Boolean).join(' · ')}
                </span>
              </div>
            ) : null}

            {wine.grapes.length > 0 ? (
              <div className="hidden flex-wrap gap-1 sm:flex">
                {wine.grapes.map((grape) => (
                  <span
                    key={grape}
                    className="rounded px-1.5 py-0.5 text-[10px]"
                    style={{
                      background: infoGrapeBg,
                      border: `1px solid ${infoGrapeBorder}`,
                      color: infoGrapeText,
                      fontFamily: 'var(--font-dm-sans), sans-serif',
                    }}
                  >
                    {grape}
                  </span>
                ))}
              </div>
            ) : null}

            <p
              className="m-0 min-w-0 max-w-full overflow-x-auto whitespace-nowrap text-[11px] leading-snug"
              style={{ fontFamily: 'var(--font-dm-sans), sans-serif' }}
            >
              {wine.prices.length > 0 ? (
                [...wine.prices]
                  .sort((a, b) => a.price - b.price)
                  .map((listing, index) => {
                    const isLowest = minPrice != null && listing.price === minPrice
                    const content = (
                      <>
                        <span style={{ color: colors.priceShop }}>{listing.shop}: </span>
                        <span
                          style={{
                            color:
                              isLowest && visualStyle === 'trial'
                                ? colors.priceLow
                                : priceAmountColor,
                            fontWeight: isLowest ? 700 : 500,
                          }}
                        >
                          {formatPrice(listing.price)}
                        </span>
                      </>
                    )

                    return (
                      <span key={listing.shop}>
                        {index > 0 ? (
                          <span aria-hidden className="inline-block" style={{ width: 12 }} />
                        ) : null}
                        {listing.url ? (
                          <a
                            href={listing.url}
                            target="_blank"
                            rel="noreferrer"
                            className="whitespace-nowrap no-underline hover:underline underline-offset-2"
                            onClick={() => {
                              trackEvent('outbound_retailer_link_clicked', {
                                wine_id: wine.id,
                                store_name: listing.shop,
                                is_lowest_price: isLowest,
                              })
                            }}
                          >
                            {content}
                          </a>
                        ) : (
                          <span className="whitespace-nowrap">{content}</span>
                        )}
                      </span>
                    )
                  })
              ) : (
                <span style={{ color: infoMuted }}>No listings</span>
              )}
            </p>
          </div>
        </div>
        </div>

        {showMobileNotes ? (
          <div className="px-2 pb-2 sm:hidden" style={{ background: colors.wineInfoBg }}>
            <UsageTipTarget tipId="notes-textfield">
              <input
                ref={notesInputRef}
                type="text"
                value={notesDraft}
                disabled={savingNotes || !isLoggedIn}
                placeholder="Your notes about this wine"
                className="w-full text-[11px] focus:outline-none transition-colors px-2 disabled:opacity-60"
                style={{
                  height: 28,
                  background: panelText.notesBg,
                  border: `1px solid ${panelText.notesBorder}`,
                  color: panelText.notesText,
                  borderRadius: colors.panelRadius,
                  fontFamily: 'var(--font-dm-sans), sans-serif',
                  caretColor: colors.accent,
                }}
                onChange={(e) => {
                  notesDirtyRef.current = true
                  setNotesDraft(e.target.value)
                }}
                onBlur={() => void saveNotes()}
                autoFocus={notesOpen && !hasNote}
              />
            </UsageTipTarget>
          </div>
        ) : null}
      </div>

      {/* Mobile review rail — icon-only vertical controls on the right. */}
      <div
        className={`relative flex flex-shrink-0 flex-col items-center justify-between gap-1 px-0.5 py-[3px] transition-colors duration-300 group/review-panel border-l sm:hidden ${
          mobileV2 ? 'w-12' : 'w-8'
        } ${visualStyle === 'trial' ? 'border-[#E4E4EE]' : ''}`}
        style={{
          ...reviewPanelSurface,
          borderColor: colors.infoBorder,
        }}
      >
        {!interactiveReady ? (
          <div aria-hidden className="min-h-[88px] w-full" />
        ) : (
          <>
            {!isLoggedIn ? <LoggedOutLoginPromptOverlay /> : null}
            <div
              className="flex h-full w-full flex-col items-center justify-between"
              style={{
                pointerEvents: isLoggedIn ? 'auto' : 'none',
                opacity: isLoggedIn ? 1 : 0.42,
              }}
            >
              <div className="flex flex-col items-center gap-1">
                <HideButton
                  active={isHidden}
                  saving={savingHide}
                  panelLabelColor={panelText.label}
                  panelTint={panelTint}
                  colors={colors}
                  visualStyle={visualStyle}
                  showLabel={false}
                  compact
                  compactScale={actionScale}
                  onClick={() => void toggleHide()}
                />
                <PreviewWishlistPicker
                  wineId={wine.id}
                  wineName={wineMarkName}
                  userId={userId}
                  review={review}
                  labelColor={panelText.label}
                  panelTint={panelTint}
                  showLabel={false}
                  compact
                  compactScale={actionScale}
                  onReviewChange={onReviewChange}
                />
              </div>
              <div className="flex flex-col items-center gap-1">
                {mobileV2 ? null : (
                  <NotesToggleButton
                    open={showMobileNotes}
                    hasNote={hasNote}
                    panelTint={panelTint}
                    colors={colors}
                    visualStyle={visualStyle}
                    onClick={() => {
                      if (hasNote) {
                        notesInputRef.current?.focus()
                        return
                      }
                      setNotesOpen((open) => !open)
                    }}
                  />
                )}
                <PreviewTriedStatusPicker
                  wineId={wine.id}
                  wineName={wineMarkName}
                  userId={userId}
                  review={review}
                  panelTint={panelTint}
                  orientation="vertical"
                  compact
                  compactScale={actionScale}
                  onReviewChange={onReviewChange}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Desktop review panel — unchanged layout. */}
      <div
        className={`relative hidden w-full flex-shrink-0 flex-col gap-1.5 px-2.5 pt-1.5 pb-2.5 transition-colors duration-300 min-w-0 group/review-panel sm:flex ${
          visualStyle === 'trial' ? 'border-l border-[#E4E4EE]' : ''
        }`}
        style={{
          ...reviewPanelSurface,
          borderColor: colors.infoBorder,
          width: REVIEW_PANEL_WIDTH,
        }}
      >
        {!interactiveReady ? (
          <div aria-hidden style={{ minHeight: 108 }} />
        ) : (
          <>
            {!isLoggedIn ? <LoggedOutLoginPromptOverlay /> : null}

            <div
              className="flex flex-col gap-1.5 min-h-0"
              style={{
                pointerEvents: isLoggedIn ? 'auto' : 'none',
                opacity: isLoggedIn ? 1 : 0.42,
              }}
            >
              <div className="flex items-start justify-between min-w-0 m-0 p-0">
                <div className="flex items-start gap-1.5 min-w-0 m-0 p-0">
                  <UsageTipTarget tipId="wishlist-button">
                    <PreviewWishlistPicker
                      wineId={wine.id}
                      wineName={wineMarkName}
                      userId={userId}
                      review={review}
                      labelColor={panelText.label}
                      panelTint={panelTint}
                      onReviewChange={onReviewChange}
                    />
                  </UsageTipTarget>
                  <UsageTipTarget tipId="shortlist-button" className="hidden">
                    <PreviewShortlistButton
                      wineId={wine.id}
                      userId={userId}
                      review={review}
                      disabled={!isLoggedIn}
                      labelColor={panelText.label}
                      onReviewChange={onReviewChange}
                    />
                  </UsageTipTarget>
                </div>

                <UsageTipTarget tipId="hide-wine">
                  <HideButton
                    active={isHidden}
                    saving={savingHide}
                    panelLabelColor={panelText.label}
                    panelTint={panelTint}
                    colors={colors}
                    visualStyle={visualStyle}
                    onClick={() => void toggleHide()}
                  />
                </UsageTipTarget>
              </div>

              <div
                style={{
                  height: 1,
                  background:
                    visualStyle === 'trial'
                      ? getTrialReviewControlStyle(panelTint, 'bookmark', false).border
                      : colors.controlIdleBorder,
                  opacity: 0.5,
                }}
              />

              <p
                className="text-[8px] font-semibold uppercase tracking-wider leading-none text-center px-1"
                style={{ color: panelText.label, fontFamily: 'var(--font-dm-sans), sans-serif' }}
              >
                Have you tried this wine?
              </p>

              <div className="flex items-end gap-1.5">
                <div className="flex-1 min-w-0">
                  <UsageTipTarget tipId="notes-textfield">
                    <input
                      type="text"
                      value={notesDraft}
                      disabled={savingNotes}
                      placeholder="Your notes about this wine"
                      className="w-full text-[11px] focus:outline-none transition-colors px-2 disabled:opacity-60"
                      style={{
                        height: 28,
                        background: panelText.notesBg,
                        border: `1px solid ${panelText.notesBorder}`,
                        color: panelText.notesText,
                        borderRadius: colors.panelRadius,
                        fontFamily: 'var(--font-dm-sans), sans-serif',
                        caretColor: colors.accent,
                      }}
                      onChange={(e) => {
                        notesDirtyRef.current = true
                        setNotesDraft(e.target.value)
                      }}
                      onBlur={() => void saveNotes()}
                    />
                  </UsageTipTarget>
                </div>
                <div className="flex flex-col gap-0.5 flex-shrink-0">
                  <p
                    className="text-[8px] uppercase tracking-wider leading-none text-center"
                    style={{ color: panelText.label, fontFamily: 'var(--font-dm-sans), sans-serif' }}
                  >
                    Buy again?
                  </p>
                  <UsageTipTarget tipId="tried-button">
                    <PreviewTriedStatusPicker
                      wineId={wine.id}
                      wineName={wineMarkName}
                      userId={userId}
                      review={review}
                      panelTint={panelTint}
                      onReviewChange={onReviewChange}
                    />
                  </UsageTipTarget>
                </div>
              </div>

              {error ? (
                <p className="text-[10px]" style={{ color: colors.errorText }}>
                  {error}
                </p>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
    </div>
  )
}
