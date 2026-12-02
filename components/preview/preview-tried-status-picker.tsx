'use client'

import { useState } from 'react'
import { ThumbsUp, ThumbsDown } from 'lucide-react'
import type { WineReview } from '@/components/wine-table'
import { InstantTooltip } from '@/components/preview/instant-tooltip'
import {
  getTrialReviewControlStyle,
  TRIAL_REVIEW_BUTTON_RADIUS,
} from '@/components/preview/preview-wishlist-picker'
import { ReviewOnTick } from '@/components/preview/review-on-tick'
import { usePreviewTheme } from '@/components/preview/preview-theme-context'
import type { PanelTint } from '@/lib/preview/preview-colors'
import { useNotifyMyWineMark } from '@/components/preview/my-wine-mark-toast'
import { trackEvent } from '@/lib/analytics'
import { saveReviewTriedStatusField, type TriedStatusValue } from '@/lib/reviews'

type PreviewTriedStatusPickerProps = {
  wineId: string
  wineName: string
  userId: string
  review?: WineReview | null
  panelTint?: PanelTint
  /** Stack thumbs vertically (mobile rail). */
  orientation?: 'horizontal' | 'vertical'
  /** Half-size controls for the mobile review rail. */
  compact?: boolean
  /** Multiplier for compact button/icon sizes (mobile-v2 uses 2). */
  compactScale?: number
  onReviewChange: (review: WineReview | null) => void
}

function normalizeTriedStatus(value: number | null | undefined): TriedStatusValue {
  if (value === 1) return 1
  if (value === 2 || value === 3) return 2
  return null
}

export function getTriedStateLabel(_value: TriedStatusValue): string {
  return 'TRIED?'
}

function buildOptimisticReview(
  review: WineReview | null | undefined,
  tried_status: TriedStatusValue,
): WineReview {
  return {
    id: review?.id ?? 'pending',
    overall_score: review?.overall_score ?? null,
    value_score: review?.value_score ?? null,
    wishlist: review?.wishlist ?? null,
    tried_status,
    shortlist: review?.shortlist ?? null,
    hide: review?.hide ?? null,
    want_to_try: review?.want_to_try ?? null,
    tried: review?.tried ?? null,
    would_buy_again: review?.would_buy_again ?? null,
    tasting_notes: review?.tasting_notes ?? null,
    tasted_on: review?.tasted_on ?? null,
  }
}

export function PreviewTriedStatusPicker({
  wineId,
  wineName,
  userId,
  review,
  panelTint = 'none',
  orientation = 'horizontal',
  compact = false,
  compactScale = 1,
  onReviewChange,
}: PreviewTriedStatusPickerProps) {
  const { colors, visualStyle } = usePreviewTheme()
  const notifyMark = useNotifyMyWineMark()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = normalizeTriedStatus(review?.tried_status)
  const trial = visualStyle === 'trial'
  const scale = compact ? Math.max(1, compactScale) : 1
  const buttonSize = compact ? 20 * scale : 28
  const iconSize = compact ? 12 * scale : 15

  async function setStatus(next: TriedStatusValue) {
    if (saving) return
    const toggle = value === next ? null : next
    const previousReview = review ?? null
    const optimisticReview = buildOptimisticReview(review, toggle)

    setSaving(true)
    setError(null)
    onReviewChange(optimisticReview)

    const result = await saveReviewTriedStatusField({
      userId,
      wineId,
      reviewId: review?.id,
      value: toggle,
    })

    setSaving(false)

    if (result.error || !result.review) {
      onReviewChange(previousReview)
      setError(result.error ?? 'Failed to save tried status.')
      return
    }

    onReviewChange(result.review)
    if (toggle === 1) {
      trackEvent('wine_marked_would_buy_again', { wine_id: wineId, action: 'set' })
    } else if (toggle === 2) {
      trackEvent('wine_marked_tried', {
        wine_id: wineId,
        would_buy_again: false,
        action: 'set',
      })
    } else if (value === 1) {
      trackEvent('wine_marked_would_buy_again', { wine_id: wineId, action: 'cleared' })
    } else if (value === 2) {
      trackEvent('wine_marked_tried', {
        wine_id: wineId,
        would_buy_again: false,
        action: 'cleared',
      })
    }
    notifyMark({
      wineId,
      wineName,
      previousReview,
      nextReview: result.review,
      markingLabel:
        toggle === 1 ? 'Buy again' : toggle === 2 ? "Don't buy again" : undefined,
    })
  }

  const upActive = value === 1
  const downActive = value === 2
  const trialUp = trial ? getTrialReviewControlStyle(panelTint, 'thumbUp', upActive) : null
  const trialDown = trial ? getTrialReviewControlStyle(panelTint, 'thumbDown', downActive) : null

  return (
    <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
      <div
        className={
          orientation === 'vertical'
            ? 'flex flex-col items-center gap-1'
            : 'flex items-center gap-1'
        }
      >
        <InstantTooltip label="Buy again">
          <button
            type="button"
            aria-label="Buy again"
            aria-pressed={upActive}
            disabled={saving}
            className="relative flex items-center justify-center transition-all hover:scale-105 flex-shrink-0"
            style={{
              width: buttonSize,
              height: buttonSize,
              border: `${trial || compact ? 1 : 1.5}px solid ${
                trialUp
                  ? trialUp.border
                  : upActive
                    ? '#8A7020'
                    : colors.controlIdleBorder
              }`,
              background: trialUp
                ? trialUp.bg
                : upActive
                  ? '#3A2E08'
                  : colors.controlIdleBg,
              color: trialUp
                ? trialUp.icon
                : upActive
                  ? '#E0C040'
                  : colors.controlIdleIcon,
              borderRadius: trial
                ? compact
                  ? '5px'
                  : TRIAL_REVIEW_BUTTON_RADIUS
                : colors.buttonRadius,
              boxShadow: trial || compact ? 'none' : colors.controlShadow,
              opacity: saving ? 0.5 : 1,
              cursor: saving ? 'wait' : 'pointer',
            }}
            onClick={() => void setStatus(1)}
          >
            <ThumbsUp
              size={iconSize}
              strokeWidth={2}
              fill={trialUp?.filled ? 'currentColor' : 'none'}
              className={trialUp?.filled ? 'fill-current' : undefined}
            />
            {upActive ? (
              <ReviewOnTick
                colors={colors}
                accentColor={trialUp?.icon ?? '#E0C040'}
              />
            ) : null}
          </button>
        </InstantTooltip>
        <InstantTooltip label="Don't buy again">
          <button
            type="button"
            aria-label="Don't buy again"
            aria-pressed={downActive}
            disabled={saving}
            className="relative flex items-center justify-center transition-all hover:scale-105 flex-shrink-0"
            style={{
              width: buttonSize,
              height: buttonSize,
              border: `${trial || compact ? 1 : 1.5}px solid ${
                trialDown
                  ? trialDown.border
                  : downActive
                    ? '#5A3030'
                    : colors.controlIdleBorder
              }`,
              background: trialDown
                ? trialDown.bg
                : downActive
                  ? '#2A1C1C'
                  : colors.controlIdleBg,
              color: trialDown
                ? trialDown.icon
                : downActive
                  ? '#F08080'
                  : colors.controlIdleIcon,
              borderRadius: trial
                ? compact
                  ? '5px'
                  : TRIAL_REVIEW_BUTTON_RADIUS
                : colors.buttonRadius,
              boxShadow: trial || compact ? 'none' : colors.controlShadow,
              opacity: saving ? 0.5 : 1,
              cursor: saving ? 'wait' : 'pointer',
            }}
            onClick={() => void setStatus(2)}
          >
            <ThumbsDown
              size={iconSize}
              strokeWidth={2}
              fill={trialDown?.filled ? 'currentColor' : 'none'}
              className={trialDown?.filled ? 'fill-current' : undefined}
            />
            {downActive ? (
              <ReviewOnTick
                colors={colors}
                accentColor={trialDown?.icon ?? '#F08080'}
              />
            ) : null}
          </button>
        </InstantTooltip>
      </div>
      {error ? (
        <span className="text-[9px] text-center" style={{ color: colors.errorText, maxWidth: 72, lineHeight: 1.2 }}>
          {error}
        </span>
      ) : null}
    </div>
  )
}
