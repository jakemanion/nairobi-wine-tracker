import Link from 'next/link'
import {
  adminLoadStyleQualityOffsets,
  adminLoadValueScoreAnchors,
  adminLoadVivinoStarLookup,
} from '@/app/admin/actions'
import { getOpenReportCounts } from '@/app/admin/report-actions'
import { AdminRatingsPanel } from '@/components/admin-ratings-panel'
import { AdminStyleQualityOffsetsPanel } from '@/components/admin-style-quality-offsets-panel'
import { AdminValueCalibrationPanel } from '@/components/admin-value-calibration-panel'
import { ADMIN_UNAUTHORIZED_MESSAGE, getSessionUserId, isActorAdmin } from '@/lib/auth/admin'
import { DEFAULT_STYLE_QUALITY_OFFSETS } from '@/lib/ratings/quality-rating'
import { DEFAULT_VALUE_SCORE_ANCHORS } from '@/lib/ratings/value-anchors'

export const dynamic = 'force-dynamic'

export default async function AdminRatingsPage() {
  if (!(await isActorAdmin())) {
    const sessionUserId = await getSessionUserId()

    return (
      <main style={{ padding: 20 }}>
        <h1 style={{ margin: 0, fontSize: 18 }}>Admin · Ratings</h1>
        <p style={{ color: '#c05050' }}>{ADMIN_UNAUTHORIZED_MESSAGE}</p>
        <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
          {!sessionUserId ? (
            <Link
              href="/login?next=/admin/ratings"
              style={{ color: '#0a7', textDecoration: 'none', fontSize: 14 }}
            >
              Log in →
            </Link>
          ) : null}
          <Link href="/" style={{ color: '#0a7', textDecoration: 'none', fontSize: 14 }}>
            ← Back to wine list
          </Link>
        </div>
      </main>
    )
  }

  const [lookupResult, anchorsResult, styleOffsetsResult, openReportCounts] = await Promise.all([
    adminLoadVivinoStarLookup(),
    adminLoadValueScoreAnchors(),
    adminLoadStyleQualityOffsets(),
    getOpenReportCounts(),
  ])

  const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
  const entries = lookupResult.entries ?? []
  const loadError = lookupResult.error
  const anchors = anchorsResult.anchors ?? [...DEFAULT_VALUE_SCORE_ANCHORS]
  const anchorsError = anchorsResult.error
  const styleOffsets = styleOffsetsResult.entries ?? [...DEFAULT_STYLE_QUALITY_OFFSETS]
  const styleOffsetsError = styleOffsetsResult.error

  return (
    <main
      style={{
        padding: '10px 12px 24px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <h1 style={{ margin: 0, fontSize: 18 }}>Admin</h1>
          <span style={{ color: '#666', fontSize: 12 }}>Ratings & value</span>
          <nav style={{ display: 'flex', gap: 10, marginLeft: 8, fontSize: 13 }}>
            <Link href="/admin" style={{ color: '#0a7', textDecoration: 'none' }}>
              Matcher
            </Link>
            <Link href="/admin/pipeline" style={{ color: '#0a7', textDecoration: 'none' }}>
              Pipeline
            </Link>
            <Link href="/admin/reports" style={{ color: '#0a7', textDecoration: 'none' }}>
              Reports
              {(openReportCounts.totalOpen ?? 0) > 0 ? (
                <span style={{ marginLeft: 4, color: '#b45309', fontWeight: 600 }}>
                  ({openReportCounts.totalOpen})
                </span>
              ) : null}
            </Link>
            <Link href="/admin/feedback" style={{ color: '#0a7', textDecoration: 'none' }}>
              Feedback
            </Link>
            <span style={{ color: '#333', fontWeight: 600 }}>Ratings</span>
          </nav>
        </div>
        <Link href="/" style={{ color: '#0a7', textDecoration: 'none', fontSize: 14 }}>
          ← Back to wine list
        </Link>
      </div>

      {!hasServiceRoleKey && (
        <p
          style={{
            margin: 0,
            padding: '8px 10px',
            background: '#fff3cd',
            border: '1px solid #e6c200',
            borderRadius: 4,
            color: '#664d00',
            fontSize: 13,
          }}
        >
          Admin writes need <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>.env.local</code>.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>Value calibration</h2>
          {anchorsError ? (
            <p style={{ color: '#c05050', margin: 0 }}>{anchorsError}</p>
          ) : loadError ? (
            <p style={{ color: '#c05050', margin: 0 }}>
              Value Vivino labels need the saved lookup below.
            </p>
          ) : (
            <AdminValueCalibrationPanel
              initialAnchors={anchors}
              savedLookupEntries={entries}
            />
          )}
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>Type quality offsets</h2>
          {styleOffsetsError ? (
            <p style={{ color: '#c05050', margin: 0 }}>{styleOffsetsError}</p>
          ) : (
            <AdminStyleQualityOffsetsPanel initialEntries={styleOffsets} />
          )}
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>Vivino → quality</h2>
          {loadError ? (
            <p style={{ color: '#c05050', margin: 0 }}>{loadError}</p>
          ) : (
            <AdminRatingsPanel initialEntries={entries} />
          )}
        </section>
      </div>
    </main>
  )
}
