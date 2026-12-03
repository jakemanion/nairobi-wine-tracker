'use client'

import { useState } from 'react'
import { Flag } from 'lucide-react'
import { InstantTooltip } from '@/components/preview/instant-tooltip'
import { ReportErrorModal } from '@/components/preview/report-error-modal'
import { usePreviewTheme } from '@/components/preview/preview-theme-context'

type ReportErrorButtonProps = {
  wineId: string
  wineLabel: string
  storeListingId?: string | null
  alreadyReported: boolean
  /** When true, nest beside admin Edit in the corner. */
  compact?: boolean
  /** Multiplier for the mobile icon-only hit target (default 1 → 18px). */
  scale?: number
  /** When true, keep the icon-only square at every breakpoint (no label chip). */
  iconOnly?: boolean
}

export function ReportErrorButton({
  wineId,
  wineLabel,
  storeListingId = null,
  alreadyReported,
  compact = true,
  scale = 1,
  iconOnly = false,
}: ReportErrorButtonProps) {
  const { colors } = usePreviewTheme()
  const [open, setOpen] = useState(false)
  const [sessionKey, setSessionKey] = useState(0)
  const [submitted, setSubmitted] = useState(alreadyReported)

  const isSubmitted = submitted || alreadyReported
  const boxPx = Math.round(18 * scale)
  const iconPx = Math.round(10 * scale)
  // Icon-only square on mobile; padded label chip from sm up (unless iconOnly).
  const layoutClass = iconOnly
    ? 'inline-flex items-center justify-center'
    : compact
      ? 'inline-flex h-[18px] w-[18px] items-center justify-center gap-1 sm:w-auto sm:px-1.5 sm:h-[18px]'
      : 'inline-flex h-[18px] w-[18px] items-center justify-center gap-1 sm:w-auto sm:px-2 sm:h-[18px]'
  const boxStyle = iconOnly
    ? { width: boxPx, height: boxPx }
    : scale !== 1
      ? { width: boxPx, height: boxPx }
      : undefined

  if (isSubmitted) {
    return (
      <span
        className={layoutClass}
        style={{
          ...boxStyle,
          borderRadius: colors.panelRadius,
          color: colors.muted,
          fontFamily: 'var(--font-dm-sans), sans-serif',
          fontSize: 10,
          lineHeight: 1,
          opacity: 0.85,
        }}
        aria-label="Report submitted for this wine"
      >
        <Flag size={iconPx} strokeWidth={2} aria-hidden />
        {iconOnly ? null : <span className="hidden sm:inline">Report submitted</span>}
      </span>
    )
  }

  return (
    <>
      <InstantTooltip label="Report an error with this listing">
        <button
          type="button"
          aria-label={`Report a problem with ${wineLabel}`}
          className={layoutClass}
          style={{
            ...boxStyle,
            borderRadius: colors.panelRadius,
            background: colors.buttonBg,
            border: `1px solid ${colors.buttonBorder}`,
            color: colors.buttonText,
            fontFamily: 'var(--font-dm-sans), sans-serif',
            fontSize: 10,
            lineHeight: 1,
            cursor: 'pointer',
            opacity: 0.9,
          }}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setSessionKey((key) => key + 1)
            setOpen(true)
          }}
        >
          <Flag size={iconPx} strokeWidth={2} aria-hidden />
          {iconOnly ? null : <span className="hidden sm:inline">Report error</span>}
        </button>
      </InstantTooltip>

      {open ? (
        <ReportErrorModal
          key={sessionKey}
          open={open}
          wineId={wineId}
          wineLabel={wineLabel}
          storeListingId={storeListingId}
          onClose={() => setOpen(false)}
          onSubmitted={() => setSubmitted(true)}
        />
      ) : null}
    </>
  )
}
