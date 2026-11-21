import Link from 'next/link'
import { PreviewWineList } from '@/components/preview/preview-wine-list'
import { PreviewThemeProvider } from '@/components/preview/preview-theme-context'
import { loadHomeWineList } from '@/lib/home/load-home-wine-list'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const data = await loadHomeWineList()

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
      <PreviewWineList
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
