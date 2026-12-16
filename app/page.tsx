import Link from 'next/link'
import { headers } from 'next/headers'
import { HomeWineExperience } from '@/components/home/home-wine-experience'
import { PreviewThemeProvider } from '@/components/preview/preview-theme-context'
import { loadHomeWineList } from '@/lib/home/load-home-wine-list'
import { isMobileUserAgent } from '@/lib/is-mobile-user-agent'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const data = await loadHomeWineList()
  const userAgent = (await headers()).get('user-agent')
  const initialIsMobile = isMobileUserAgent(userAgent)

  if (data.errorMessage) {
    return (
      <main className="p-6">
        <p style={{ color: '#c05050' }}>Error: {data.errorMessage}</p>
        <Link href="/" style={{ color: '#C93048' }}>
          Back to wine list
        </Link>
      </main>
    )
  }

  return (
    <PreviewThemeProvider>
      <HomeWineExperience
        key={data.isLoggedIn ? data.userId : 'guest'}
        initialIsMobile={initialIsMobile}
        isLoggedIn={data.isLoggedIn}
        isAdmin={data.isAdmin}
        userId={data.userId}
        userName={data.userName}
        userEmail={data.userEmail}
        wines={data.wines}
        reportedWineIds={data.reportedWineIds}
        valueAnchors={data.valueAnchors}
        styleOffsets={data.styleOffsets}
      />
    </PreviewThemeProvider>
  )
}
