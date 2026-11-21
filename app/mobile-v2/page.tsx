import Link from 'next/link'
import type { Metadata } from 'next'
import { MobileV2Frame } from '@/components/mobile-v2/mobile-v2-frame'
import { MobileV2WineList } from '@/components/mobile-v2/mobile-v2-wine-list'
import { PreviewThemeProvider } from '@/components/preview/preview-theme-context'
import { loadHomeWineList } from '@/lib/home/load-home-wine-list'
import '@/components/mobile-v2/mobile-v2.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'WineDiviner: Nairobi (mobile v2)',
  robots: { index: false, follow: false },
}

type MobileV2PageProps = {
  searchParams: Promise<{ embed?: string }>
}

export default async function MobileV2Page({ searchParams }: MobileV2PageProps) {
  const { embed } = await searchParams

  // Desktop visits /mobile-v2 → phone iframe. Real UI lives at ?embed=1
  // (also used on actual phones after the frame redirects).
  if (embed !== '1') {
    return <MobileV2Frame />
  }

  const data = await loadHomeWineList()

  if (data.errorMessage) {
    return (
      <main className="p-6">
        <p style={{ color: '#c05050' }}>Error: {data.errorMessage}</p>
        <Link href="/mobile-v2?embed=1" style={{ color: '#C93048' }}>
          Back to mobile v2
        </Link>
      </main>
    )
  }

  return (
    <PreviewThemeProvider>
      <MobileV2WineList
        key={data.isLoggedIn ? data.userId : 'guest'}
        isLoggedIn={data.isLoggedIn}
        isAdmin={data.isAdmin}
        userId={data.userId}
        userName={data.userName}
        userEmail={data.userEmail}
        wines={data.wines}
        reportedWineIds={data.reportedWineIds}
        valueAnchors={data.valueAnchors}
      />
    </PreviewThemeProvider>
  )
}
