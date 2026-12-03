import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

/** Former redesign preview — mobile-v2 now ships as the main mobile `/` experience. */
export default function MobileV2Page() {
  redirect('/')
}
