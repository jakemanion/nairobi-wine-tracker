'use client'

/**
 * Desktop designer chrome: iframe at phone width so Tailwind `sm:` breakpoints
 * match a real mobile viewport. On narrow screens, skip the frame and load embed.
 */

import { useEffect, useState } from 'react'

const EMBED_SRC = '/mobile-v2?embed=1'

export function MobileV2Frame() {
  const [mode, setMode] = useState<'pending' | 'phone' | 'desktop'>('pending')

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const sync = () => {
      if (media.matches) {
        window.location.replace(EMBED_SRC)
        return
      }
      setMode('desktop')
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  if (mode !== 'desktop') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1a1a1a] text-[15px] text-white/60">
        Loading mobile v2…
      </div>
    )
  }

  return (
    <div className="flex min-h-screen justify-center bg-[#1a1a1a] px-4 py-6">
      <div className="flex w-full max-w-[430px] flex-col gap-3">
        <p className="text-center text-[15px] font-medium tracking-wide text-white/55">
          mobile-v2 · not live ·{' '}
          <a href={EMBED_SRC} className="underline underline-offset-2 hover:text-white/80">
            open full page
          </a>
        </p>
        <iframe
          title="WineDiviner mobile v2"
          src={EMBED_SRC}
          className="h-[min(100dvh,52rem)] w-full overflow-hidden rounded-[1.75rem] bg-black shadow-[0_24px_64px_rgba(0,0,0,0.45)] ring-1 ring-white/10"
        />
      </div>
    </div>
  )
}
