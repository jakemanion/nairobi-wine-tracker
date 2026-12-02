'use client'

import Link from 'next/link'
import { Share2 } from 'lucide-react'
import { LoginNavLink } from '@/components/auth/login-nav-link'
import { RegisterNavLink } from '@/components/auth/register-nav-link'
import { FeedbackEntry } from '@/components/preview/feedback-entry'
import { InstantTooltip } from '@/components/preview/instant-tooltip'
import { MyWinesFilterBar } from '@/components/preview/preview-toolbar-quick-filters'
import { PreviewUserMenu } from '@/components/preview/preview-user-menu'
import { LEGAL_LINKS } from '@/components/site-footer'
import { usePreviewTheme } from '@/components/preview/preview-theme-context'
import type { PreviewColors } from '@/lib/preview/preview-colors'
import type { WineFilters } from '@/lib/wine-filters'

const MOBILE_V2_PATH = '/mobile-v2'

type MobileV2ListFooterProps = {
  colors: PreviewColors
  filters: WineFilters
  onFiltersChange: (filters: WineFilters) => void
  isLoggedIn: boolean
  userName?: string
  userEmail?: string
  onShareClick?: () => void
}

/** Always-visible mobile footer for the v2 redesign route. */
export function MobileV2ListFooter({
  colors,
  filters,
  onFiltersChange,
  isLoggedIn,
  userName = '',
  userEmail = '',
  onShareClick,
}: MobileV2ListFooterProps) {
  const { visualStyle } = usePreviewTheme()
  const linkStyle = {
    color: colors.headerAccent,
    fontFamily: 'var(--font-dm-sans), sans-serif',
  } as const

  return (
    <div>
      <div className={isLoggedIn ? 'h-[9.5rem] shrink-0' : 'h-[3.25rem] shrink-0'} aria-hidden />
      <footer
        className="fixed bottom-0 left-0 right-0 z-40"
        style={{
          background: colors.headerBg,
          borderTop: `1px solid ${colors.headerBorder}`,
          boxShadow: '0 -4px 16px rgba(0,0,0,0.12)',
        }}
      >
        {isLoggedIn ? (
          <div className="mx-auto flex items-end gap-2 px-2 pt-1.5">
            <div className="min-w-0 flex-1">
              <MyWinesFilterBar
                colors={colors}
                filters={filters}
                onFiltersChange={onFiltersChange}
                showLabels
              />
            </div>
            <div className="flex flex-shrink-0 items-center gap-1.5 pb-1">
              <InstantTooltip label="Share your lists!" placement="top">
                <button
                  type="button"
                  aria-label="Share your lists!"
                  className="inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full"
                  style={{
                    background: visualStyle === 'trial' ? '#FFFFFF' : colors.headerAccent,
                    border: `1px solid ${colors.buttonBorder}`,
                    color: visualStyle === 'trial' ? colors.headerTitle : '#FFFFFF',
                    cursor: 'pointer',
                  }}
                  onClick={onShareClick}
                >
                  <Share2 size={15} strokeWidth={2} fill="none" />
                </button>
              </InstantTooltip>
              <PreviewUserMenu
                colors={colors}
                theme={colors.headerNavTheme}
                userName={userName}
                userEmail={userEmail}
              />
            </div>
          </div>
        ) : null}

        <div
          className="mx-auto flex items-center justify-between gap-3 px-3 py-2"
          style={{
            borderTop: isLoggedIn ? `1px solid ${colors.headerBorder}` : undefined,
          }}
        >
          <nav aria-label="Legal and feedback" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <details className="relative">
              <summary
                className="cursor-pointer list-none text-[13px] font-semibold underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden"
                style={linkStyle}
              >
                Legal
              </summary>
              <div
                className="absolute bottom-full left-0 z-50 mb-1 flex min-w-[11rem] flex-col gap-1 p-2.5"
                style={{
                  background: colors.toolbarBg,
                  border: `1px solid ${colors.toolbarBorder}`,
                  borderRadius: colors.panelRadius,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                }}
              >
                {LEGAL_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="rounded px-2 py-1.5 text-[12px] no-underline hover:underline underline-offset-2"
                    style={linkStyle}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </details>
            <FeedbackEntry colors={colors}>
              {(openFeedback) => (
                <button
                  type="button"
                  onClick={openFeedback}
                  className="border-0 bg-transparent p-0 text-[13px] font-semibold underline-offset-2 hover:underline"
                  style={{ ...linkStyle, cursor: 'pointer' }}
                >
                  Feedback
                </button>
              )}
            </FeedbackEntry>
          </nav>

          {!isLoggedIn ? (
            <div className="flex flex-shrink-0 items-center gap-2">
              <LoginNavLink theme={colors.headerNavTheme} nextPath={MOBILE_V2_PATH} />
              <RegisterNavLink theme={colors.headerNavTheme} />
            </div>
          ) : null}
        </div>
      </footer>
    </div>
  )
}
