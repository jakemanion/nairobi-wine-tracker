'use server'

import { revalidatePath } from 'next/cache'
import { requireAdminAccess } from '@/lib/auth/admin'
import { buildWineFromListing } from '@/lib/build-wine-from-listing'
import { normalizeGrapeVarieties } from '@/lib/grape-varieties'
import { normalizeOptionalHttpUrl, sanitizeHttpUrl } from '@/lib/safe-http-url'
import { createAdminClient } from '@/lib/supabase-admin'
import { MAX_IMAGE_BYTES, validateLocalImageBytes } from '@/lib/wine-image-download'
import { WINE_IMAGES_BUCKET, wineImageStoragePath } from '@/lib/wine-images'
import {
  normalizeStoreListing,
  normalizeStoreListingImport,
  type StoreListingField,
  type StoreListingImportRecord,
  type StoreListingRecord,
} from '@/lib/store-listings'
import {
  DEFAULT_STYLE_QUALITY_OFFSETS,
  isValidQualityOverride,
  isValidStyleQualityOffset,
  loadLookupTable,
  parseRatingNumber,
  vivinoToQualityRating,
  type StyleQualityOffsetEntry,
  type VivinoStarLookupTable,
} from '@/lib/ratings/quality-rating'
import {
  DEFAULT_VALUE_SCORE_ANCHORS,
  validateValueScoreAnchor,
  type ValueScoreAnchor,
} from '@/lib/ratings/value-anchors'
import type { WineField, WineRecord } from '@/lib/wines'

const wineSelect = `
  id,
  producer,
  wine_name,
  vintage,
  country,
  region,
  grape_varieties,
  style,
  vivino_url,
  vivino_rating,
  vivino_match_confidence,
  vivino_enrichment_status,
  quality_rating,
  quality_rating_override,
  hosted_image_path,
  image_migration_status,
  image_source_listing_id,
  show_on_site,
  editors_pick
`

const listingSelect = `
  id,
  store_id,
  raw_title,
  store_product_url,
  image_url,
  current_price_ksh,
  wine_id,
  in_stock,
  producer,
  vintage,
  country,
  region,
  style,
  grape_varieties,
  stores (
    id,
    name
  ),
  wines!wine_id (
    id,
    producer,
    wine_name,
    vintage
  )
`

const importSelect = `
  id,
  store_id,
  raw_title,
  store_product_url,
  image_url,
  current_price_ksh,
  in_stock,
  producer,
  vintage,
  country,
  region,
  style,
  grape_varieties,
  status,
  matched_store_listing_id,
  stores (
    id,
    name
  )
`

type WineMutationResult =
  | { wine: WineRecord; error?: undefined }
  | { wine?: undefined; error: string }

type ListingMutationResult =
  | { listing: StoreListingRecord; error?: undefined }
  | { listing?: undefined; error: string }

type ImportMutationResult =
  | { importRow: StoreListingImportRecord; error?: undefined }
  | { importRow?: undefined; error: string }

function adminErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message
  return fallback
}

function getAdminClient() {
  try {
    return { client: createAdminClient(), configError: null as string | null }
  } catch (error) {
    return {
      client: null,
      configError: adminErrorMessage(error, 'Admin database client is not configured.'),
    }
  }
}

function revalidateWinePages() {
  revalidatePath('/admin')
  revalidatePath('/admin/ratings')
  revalidatePath('/')
}

async function recomputeAllQualityRatings(
  client: NonNullable<ReturnType<typeof getAdminClient>['client']>,
  table: VivinoStarLookupTable,
): Promise<{ updated: number; error?: string }> {
  const { data, error } = await client.from('wines').select('id, vivino_rating')
  if (error) return { updated: 0, error: error.message }

  const rows = data ?? []
  let updated = 0
  const chunkSize = 100

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize)
    const results = await Promise.all(
      chunk.map((row) => {
        const quality = vivinoToQualityRating(
          parseRatingNumber(row.vivino_rating),
          table,
        )
        return client
          .from('wines')
          .update({ quality_rating: quality })
          .eq('id', row.id)
      }),
    )
    for (const result of results) {
      if (result.error) return { updated, error: result.error.message }
      updated += 1
    }
  }

  return { updated }
}

export async function adminUpdateWineField({
  wineId,
  field,
  value,
}: {
  wineId: string
  field: WineField
  value: string | number | null
}): Promise<WineMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  let nextValue: string | number | null = value
  if (field === 'vivino_url') {
    const normalized = normalizeOptionalHttpUrl(value)
    if (!normalized.ok) return { error: normalized.error }
    nextValue = normalized.value
  }

  const updatePayload: Record<string, string | number | null> = {
    [field]: nextValue,
  }

  if (field === 'vivino_rating') {
    try {
      const table = await loadLookupTable(client)
      updatePayload.quality_rating = vivinoToQualityRating(
        parseRatingNumber(nextValue),
        table,
      )
    } catch (error) {
      return { error: adminErrorMessage(error, 'Failed to recompute quality rating.') }
    }
  }

  const { data, error } = await client
    .from('wines')
    .update(updatePayload)
    .eq('id', wineId)
    .select(wineSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Update failed — no row returned.' }

  revalidateWinePages()
  return { wine: data as WineRecord }
}

export async function adminSetWineQualityOverride({
  wineId,
  override,
}: {
  wineId: string
  override: number | null
}): Promise<WineMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  if (!isValidQualityOverride(override)) {
    return { error: 'Override must be between 0 and 5 in 0.25 steps, or empty to clear.' }
  }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('wines')
    .update({ quality_rating_override: override })
    .eq('id', wineId)
    .select(wineSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Update failed — no row returned.' }

  revalidateWinePages()
  return { wine: data as WineRecord }
}

export type VivinoStarLookupEntry = {
  vivino_key: string
  star_rating: number
}

export async function adminLoadVivinoStarLookup(): Promise<
  { entries: VivinoStarLookupEntry[]; error?: undefined } | { entries?: undefined; error: string }
> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('vivino_star_lookup')
    .select('vivino_key, star_rating')
    .order('vivino_key', { ascending: true })

  if (error) return { error: error.message }

  const entries: VivinoStarLookupEntry[] = (data ?? []).map((row) => ({
    vivino_key: String(row.vivino_key),
    star_rating: parseRatingNumber(row.star_rating) ?? 0,
  }))

  return { entries }
}

export async function adminSaveVivinoStarLookup(
  entries: VivinoStarLookupEntry[],
): Promise<{ updatedWines: number; error?: string }> {
  const access = await requireAdminAccess()
  if (!access.ok) return { updatedWines: 0, error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { updatedWines: 0, error: configError! }

  if (!Array.isArray(entries) || entries.length === 0) {
    return { updatedWines: 0, error: 'Lookup table cannot be empty.' }
  }

  const seen = new Set<string>()
  const normalized: VivinoStarLookupEntry[] = []
  for (const entry of entries) {
    const key = String(entry.vivino_key ?? '').trim()
    if (!/^\d+\.\d$/.test(key)) {
      return { updatedWines: 0, error: `Invalid Vivino key "${key}" (expected one decimal, e.g. 3.5).` }
    }
    if (seen.has(key)) {
      return { updatedWines: 0, error: `Duplicate Vivino key "${key}".` }
    }
    seen.add(key)
    if (!isValidQualityOverride(entry.star_rating)) {
      return {
        updatedWines: 0,
        error: `Invalid star rating for ${key} (need 0–5 in 0.25 steps).`,
      }
    }
    normalized.push({ vivino_key: key, star_rating: entry.star_rating })
  }

  const now = new Date().toISOString()
  const { error: upsertError } = await client.from('vivino_star_lookup').upsert(
    normalized.map((row) => ({
      vivino_key: row.vivino_key,
      star_rating: row.star_rating,
      updated_at: now,
    })),
    { onConflict: 'vivino_key' },
  )
  if (upsertError) return { updatedWines: 0, error: upsertError.message }

  const keepKeys = normalized.map((row) => row.vivino_key)
  const { data: existing, error: existingError } = await client
    .from('vivino_star_lookup')
    .select('vivino_key')
  if (existingError) return { updatedWines: 0, error: existingError.message }

  const toDelete = (existing ?? [])
    .map((row) => String(row.vivino_key))
    .filter((key) => !keepKeys.includes(key))
  if (toDelete.length > 0) {
    const { error: deleteError } = await client
      .from('vivino_star_lookup')
      .delete()
      .in('vivino_key', toDelete)
    if (deleteError) return { updatedWines: 0, error: deleteError.message }
  }

  const table: VivinoStarLookupTable = Object.fromEntries(
    normalized.map((row) => [row.vivino_key, row.star_rating]),
  )
  const recompute = await recomputeAllQualityRatings(client, table)
  if (recompute.error) {
    return { updatedWines: recompute.updated, error: recompute.error }
  }

  revalidateWinePages()
  return { updatedWines: recompute.updated }
}

export async function adminLoadStyleQualityOffsets(): Promise<
  | { entries: StyleQualityOffsetEntry[]; error?: undefined }
  | { entries?: undefined; error: string }
> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('style_quality_offsets')
    .select('style, offset')
    .order('style', { ascending: true })

  if (error) return { error: error.message }

  const entries: StyleQualityOffsetEntry[] = []
  for (const row of data ?? []) {
    const style = String(row.style ?? '').trim()
    const offset = parseRatingNumber(row.offset)
    if (!style || offset == null) continue
    entries.push({ style, offset })
  }

  return {
    entries: entries.length > 0 ? entries : [...DEFAULT_STYLE_QUALITY_OFFSETS],
  }
}

export async function adminSaveStyleQualityOffsets(
  entries: StyleQualityOffsetEntry[],
): Promise<{ saved: number; error?: string }> {
  const access = await requireAdminAccess()
  if (!access.ok) return { saved: 0, error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { saved: 0, error: configError! }

  if (!Array.isArray(entries) || entries.length === 0) {
    return { saved: 0, error: 'Style offsets cannot be empty.' }
  }

  const seen = new Set<string>()
  const normalized: StyleQualityOffsetEntry[] = []
  for (const entry of entries) {
    const style = String(entry.style ?? '').trim()
    if (!style) {
      return { saved: 0, error: 'Each row needs a style name.' }
    }
    const key = style.toLowerCase()
    if (seen.has(key)) {
      return { saved: 0, error: `Duplicate style "${style}".` }
    }
    seen.add(key)
    const offset = parseRatingNumber(entry.offset)
    if (offset == null || !isValidStyleQualityOffset(offset)) {
      return {
        saved: 0,
        error: `Invalid offset for ${style} (need -5..5 in 0.25 steps).`,
      }
    }
    normalized.push({ style, offset })
  }

  const now = new Date().toISOString()
  const { error: upsertError } = await client.from('style_quality_offsets').upsert(
    normalized.map((row) => ({
      style: row.style,
      offset: row.offset,
      updated_at: now,
    })),
    { onConflict: 'style' },
  )
  if (upsertError) return { saved: 0, error: upsertError.message }

  const keepStyles = new Set(normalized.map((row) => row.style))
  const { data: existing, error: existingError } = await client
    .from('style_quality_offsets')
    .select('style')
  if (existingError) return { saved: 0, error: existingError.message }

  const toDelete = (existing ?? [])
    .map((row) => String(row.style ?? '').trim())
    .filter((style) => style && !keepStyles.has(style))
  if (toDelete.length > 0) {
    const { error: deleteError } = await client
      .from('style_quality_offsets')
      .delete()
      .in('style', toDelete)
    if (deleteError) return { saved: 0, error: deleteError.message }
  }

  revalidateWinePages()
  return { saved: normalized.length }
}

export async function adminLoadValueScoreAnchors(): Promise<
  { anchors: ValueScoreAnchor[]; error?: undefined } | { anchors?: undefined; error: string }
> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('value_score_anchors')
    .select('quality_rating, five_star_max_price, one_star_price')
    .order('quality_rating', { ascending: true })

  if (error) return { error: error.message }

  const anchors: ValueScoreAnchor[] = []
  for (const row of data ?? []) {
    const quality = parseRatingNumber(row.quality_rating)
    const five = parseRatingNumber(row.five_star_max_price)
    const one = parseRatingNumber(row.one_star_price)
    if (quality == null || five == null || one == null) continue
    anchors.push({
      quality_rating: quality,
      five_star_max_price: Math.round(five),
      one_star_price: Math.round(one),
    })
  }

  return {
    anchors: anchors.length > 0 ? anchors : [...DEFAULT_VALUE_SCORE_ANCHORS],
  }
}

export async function adminSaveValueScoreAnchors(
  anchors: ValueScoreAnchor[],
): Promise<{ saved: number; error?: string }> {
  const access = await requireAdminAccess()
  if (!access.ok) return { saved: 0, error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { saved: 0, error: configError! }

  if (!Array.isArray(anchors) || anchors.length === 0) {
    return { saved: 0, error: 'Value calibration cannot be empty.' }
  }

  const seen = new Set<number>()
  const normalized: ValueScoreAnchor[] = []
  for (const entry of anchors) {
    const quality = parseRatingNumber(entry.quality_rating)
    const five = parseRatingNumber(entry.five_star_max_price)
    const one = parseRatingNumber(entry.one_star_price)
    if (quality == null || five == null || one == null) {
      return { saved: 0, error: 'Each anchor needs quality, 5★ max price, and 1★ price.' }
    }
    if (seen.has(quality)) {
      return { saved: 0, error: `Duplicate quality rating ${quality}.` }
    }
    seen.add(quality)
    const row: ValueScoreAnchor = {
      quality_rating: quality,
      five_star_max_price: Math.round(five),
      one_star_price: Math.round(one),
    }
    const invalid = validateValueScoreAnchor(row)
    if (invalid) return { saved: 0, error: invalid }
    normalized.push(row)
  }

  const now = new Date().toISOString()
  const { error: upsertError } = await client.from('value_score_anchors').upsert(
    normalized.map((row) => ({
      quality_rating: row.quality_rating,
      five_star_max_price: row.five_star_max_price,
      one_star_price: row.one_star_price,
      updated_at: now,
    })),
    { onConflict: 'quality_rating' },
  )
  if (upsertError) return { saved: 0, error: upsertError.message }

  const keepQualities = normalized.map((row) => row.quality_rating)
  const { data: existing, error: existingError } = await client
    .from('value_score_anchors')
    .select('quality_rating')
  if (existingError) return { saved: 0, error: existingError.message }

  const toDelete = (existing ?? [])
    .map((row) => parseRatingNumber(row.quality_rating))
    .filter((q): q is number => q != null && !keepQualities.includes(q))
  if (toDelete.length > 0) {
    const { error: deleteError } = await client
      .from('value_score_anchors')
      .delete()
      .in('quality_rating', toDelete)
    if (deleteError) return { saved: 0, error: deleteError.message }
  }

  revalidateWinePages()
  return { saved: normalized.length }
}

export async function adminCreateWine(
  data: Partial<Omit<WineRecord, 'id'>> = {},
): Promise<WineMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const insertPayload = { ...data }
  if ('vivino_url' in insertPayload) {
    const normalized = normalizeOptionalHttpUrl(insertPayload.vivino_url ?? null)
    if (!normalized.ok) return { error: normalized.error }
    insertPayload.vivino_url = normalized.value
  }

  const { data: wine, error } = await client
    .from('wines')
    .insert(insertPayload)
    .select(wineSelect)
    .single()

  if (error) return { error: error.message }

  revalidateWinePages()
  return { wine: wine as WineRecord }
}

export async function adminUpdateStoreListingField({
  listingId,
  field,
  value,
}: {
  listingId: string
  field: StoreListingField
  value: string | number | boolean | null
}): Promise<ListingMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  let nextValue: string | number | boolean | null = value
  if (field === 'store_product_url') {
    const normalized = normalizeOptionalHttpUrl(value)
    if (!normalized.ok) return { error: normalized.error }
    nextValue = normalized.value
  }

  const { data, error } = await client
    .from('store_listings')
    .update({ [field]: nextValue })
    .eq('id', listingId)
    .select(listingSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Update failed — no row returned.' }

  revalidateWinePages()
  return { listing: normalizeStoreListing(data) }
}

export async function adminMatchStoreListingToWine({
  listingId,
  wineId,
}: {
  listingId: string
  wineId: string
}): Promise<ListingMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('store_listings')
    .update({ wine_id: wineId })
    .eq('id', listingId)
    .select(listingSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Match failed — no row returned.' }

  revalidateWinePages()
  return { listing: normalizeStoreListing(data) }
}

export async function adminClearStoreListingMatch(
  listingId: string,
): Promise<ListingMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('store_listings')
    .update({ wine_id: null })
    .eq('id', listingId)
    .select(listingSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Clear match failed — no row returned.' }

  revalidateWinePages()
  return { listing: normalizeStoreListing(data) }
}

export async function adminMatchImportToStoreListing({
  importId,
  storeListingId,
}: {
  importId: string
  storeListingId: string
}): Promise<ImportMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('store_listings_imports')
    .update({ matched_store_listing_id: storeListingId, status: 'matched' })
    .eq('id', importId)
    .select(importSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Import match failed — no row returned.' }

  revalidatePath('/admin')
  return { importRow: normalizeStoreListingImport(data) }
}

export async function adminUpdateImportStatus({
  importId,
  status,
}: {
  importId: string
  status: string
}): Promise<ImportMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('store_listings_imports')
    .update({ status })
    .eq('id', importId)
    .select(importSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Import status update failed — no row returned.' }

  revalidatePath('/admin')
  return { importRow: normalizeStoreListingImport(data) }
}

export async function adminMarkImportsDone(
  importIds: string[],
): Promise<
  | { importRows: StoreListingImportRecord[]; updatedCount: number; error?: undefined }
  | { importRows?: undefined; updatedCount: number; error: string }
> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error, updatedCount: 0 }

  if (importIds.length === 0) return { importRows: [], updatedCount: 0 }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError!, updatedCount: 0 }

  const { data, error } = await client
    .from('store_listings_imports')
    .update({ status: 'done' })
    .in('id', importIds)
    .select(importSelect)

  if (error) return { error: error.message, updatedCount: 0 }

  const importRows = (data ?? []).map(normalizeStoreListingImport)
  revalidatePath('/admin')
  return { importRows, updatedCount: importRows.length }
}

function storeListingInsertFromImport(
  importRow: StoreListingImportRecord,
  storeId: string,
) {
  return {
    store_id: storeId,
    raw_title: importRow.raw_title,
    store_product_url: sanitizeHttpUrl(importRow.store_product_url),
    image_url: sanitizeHttpUrl(importRow.image_url),
    current_price_ksh: importRow.current_price_ksh,
    in_stock: importRow.in_stock,
    producer: importRow.producer,
    vintage: importRow.vintage,
    country: importRow.country,
    region: importRow.region,
    style: importRow.style,
    grape_varieties: normalizeGrapeVarieties(importRow.grape_varieties),
    wine_id: null,
  }
}

function importRowStoreId(importRow: StoreListingImportRecord): string | null {
  return importRow.store_id ?? importRow.stores?.id ?? null
}

function isBulkAddImportCandidate(importRow: StoreListingImportRecord): boolean {
  if (importRow.matched_store_listing_id) return false
  if (importRow.status?.trim().toLowerCase() === 'done') return false
  return Boolean(importRowStoreId(importRow))
}

export async function adminCreateStoreListingFromImport(
  importRow: StoreListingImportRecord,
): Promise<
  | { listing: StoreListingRecord; importRow: StoreListingImportRecord; error?: undefined }
  | { listing?: undefined; importRow?: undefined; error: string }
> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const storeId = importRowStoreId(importRow)
  if (!storeId) return { error: 'Import has no store id.' }

  const { data: listingData, error: listingError } = await client
    .from('store_listings')
    .insert(storeListingInsertFromImport(importRow, storeId))
    .select(listingSelect)
    .maybeSingle()

  if (listingError) return { error: listingError.message }
  if (!listingData) return { error: 'Failed to create store listing.' }

  const listing = normalizeStoreListing(listingData)

  const { data: matchedImport, error: matchError } = await client
    .from('store_listings_imports')
    .update({
      matched_store_listing_id: listing.id,
      status: 'done',
    })
    .eq('id', importRow.id)
    .select(importSelect)
    .maybeSingle()

  if (matchError) {
    return {
      error: `Store listing created but import link failed: ${matchError.message}`,
    }
  }
  if (!matchedImport) {
    return { error: 'Store listing created but import link returned no row.' }
  }

  revalidateWinePages()
  return {
    listing,
    importRow: normalizeStoreListingImport(matchedImport),
  }
}

export async function adminBulkCreateStoreListingsFromImports(
  importIds: string[],
): Promise<
  | {
      listings: StoreListingRecord[]
      importRows: StoreListingImportRecord[]
      createdCount: number
      error?: undefined
    }
  | {
      listings: StoreListingRecord[]
      importRows: StoreListingImportRecord[]
      createdCount: number
      error: string
    }
> {
  const access = await requireAdminAccess()
  if (!access.ok) {
    return { listings: [], importRows: [], createdCount: 0, error: access.error }
  }

  if (importIds.length === 0) {
    return { listings: [], importRows: [], createdCount: 0 }
  }

  const { client, configError } = getAdminClient()
  if (!client) {
    return { listings: [], importRows: [], createdCount: 0, error: configError! }
  }

  const { data: importData, error: importFetchError } = await client
    .from('store_listings_imports')
    .select(importSelect)
    .in('id', importIds)

  if (importFetchError) {
    return {
      listings: [],
      importRows: [],
      createdCount: 0,
      error: importFetchError.message,
    }
  }

  const candidates = (importData ?? [])
    .map(normalizeStoreListingImport)
    .filter(isBulkAddImportCandidate)

  const createdListings: StoreListingRecord[] = []
  const updatedImports: StoreListingImportRecord[] = []

  for (const importRow of candidates) {
    const storeId = importRowStoreId(importRow)
    if (!storeId) continue

    const { data: listingData, error: listingError } = await client
      .from('store_listings')
      .insert(storeListingInsertFromImport(importRow, storeId))
      .select(listingSelect)
      .maybeSingle()

    if (listingError || !listingData) {
      revalidateWinePages()
      return {
        listings: createdListings,
        importRows: updatedImports,
        createdCount: createdListings.length,
        error: `Stopped after ${createdListings.length} created. Failed on "${importRow.raw_title ?? importRow.id}": ${listingError?.message ?? 'no row returned'}`,
      }
    }

    const listing = normalizeStoreListing(listingData)

    const { data: matchedImport, error: matchError } = await client
      .from('store_listings_imports')
      .update({
        matched_store_listing_id: listing.id,
        status: 'done',
      })
      .eq('id', importRow.id)
      .select(importSelect)
      .maybeSingle()

    if (matchError || !matchedImport) {
      revalidateWinePages()
      return {
        listings: [...createdListings, listing],
        importRows: updatedImports,
        createdCount: createdListings.length + 1,
        error: `Created listing for "${importRow.raw_title ?? importRow.id}" but failed to mark import done: ${matchError?.message ?? 'no row returned'}`,
      }
    }

    createdListings.push(listing)
    updatedImports.push(normalizeStoreListingImport(matchedImport))
  }

  revalidateWinePages()
  return {
    listings: createdListings,
    importRows: updatedImports,
    createdCount: createdListings.length,
  }
}

export async function adminDeleteStoreListing(
  listingId: string,
): Promise<{ error?: string }> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { error } = await client.from('store_listings').delete().eq('id', listingId)

  if (error) return { error: error.message }

  revalidateWinePages()
  return {}
}

export async function adminDeleteWine(wineId: string): Promise<{ error?: string }> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { error: unlinkError } = await client
    .from('store_listings')
    .update({ wine_id: null })
    .eq('wine_id', wineId)

  if (unlinkError) return { error: unlinkError.message }

  const { error: reviewsError } = await client.from('reviews').delete().eq('wine_id', wineId)

  if (reviewsError) return { error: reviewsError.message }

  const { error } = await client.from('wines').delete().eq('id', wineId)

  if (error) return { error: error.message }

  revalidateWinePages()
  return {}
}

export async function adminPromoteListingToCanonicalWine(
  listing: StoreListingRecord,
): Promise<
  | { wine: WineRecord; listing: StoreListingRecord; error?: undefined }
  | { wine?: undefined; listing?: undefined; error: string }
> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const wineResult = await adminCreateWine(buildWineFromListing(listing))
  if (wineResult.error || !wineResult.wine) {
    return { error: wineResult.error ?? 'Failed to create wine.' }
  }

  const matchResult = await adminMatchStoreListingToWine({
    listingId: listing.id,
    wineId: wineResult.wine.id,
  })

  if (matchResult.error || !matchResult.listing) {
    return { error: matchResult.error ?? 'Wine created but linking failed.' }
  }

  revalidateWinePages()
  return {
    wine: wineResult.wine,
    listing: matchResult.listing,
  }
}

export async function adminBulkPromoteListingsToCanonicalWines(
  listingIds: string[],
): Promise<
  | {
      wines: WineRecord[]
      listings: StoreListingRecord[]
      createdCount: number
      error?: undefined
    }
  | {
      wines: WineRecord[]
      listings: StoreListingRecord[]
      createdCount: number
      error: string
    }
> {
  const access = await requireAdminAccess()
  if (!access.ok) {
    return { wines: [], listings: [], createdCount: 0, error: access.error }
  }

  if (listingIds.length === 0) {
    return { wines: [], listings: [], createdCount: 0 }
  }

  const { client, configError } = getAdminClient()
  if (!client) {
    return { wines: [], listings: [], createdCount: 0, error: configError! }
  }

  const { data: listingData, error: listingFetchError } = await client
    .from('store_listings')
    .select(listingSelect)
    .in('id', listingIds)
    .is('wine_id', null)

  if (listingFetchError) {
    return {
      wines: [],
      listings: [],
      createdCount: 0,
      error: listingFetchError.message,
    }
  }

  const candidates = (listingData ?? []).map(normalizeStoreListing)
  const createdWines: WineRecord[] = []
  const updatedListings: StoreListingRecord[] = []

  for (const listing of candidates) {
    const { data: wineData, error: wineError } = await client
      .from('wines')
      .insert(buildWineFromListing(listing))
      .select(wineSelect)
      .single()

    if (wineError || !wineData) {
      revalidateWinePages()
      return {
        wines: createdWines,
        listings: updatedListings,
        createdCount: createdWines.length,
        error: `Stopped after ${createdWines.length} created. Failed on "${listing.raw_title ?? listing.id}": ${wineError?.message ?? 'no wine returned'}`,
      }
    }

    const wine = wineData as WineRecord

    const { data: matchedListing, error: matchError } = await client
      .from('store_listings')
      .update({ wine_id: wine.id })
      .eq('id', listing.id)
      .select(listingSelect)
      .maybeSingle()

    if (matchError || !matchedListing) {
      revalidateWinePages()
      return {
        wines: [...createdWines, wine],
        listings: updatedListings,
        createdCount: createdWines.length + 1,
        error: `Created wine for "${listing.raw_title ?? listing.id}" but linking failed: ${matchError?.message ?? 'no listing returned'}`,
      }
    }

    createdWines.push(wine)
    updatedListings.push(normalizeStoreListing(matchedListing))
  }

  revalidateWinePages()
  return {
    wines: createdWines,
    listings: updatedListings,
    createdCount: createdWines.length,
  }
}

export async function adminSetWineShowOnSite({
  wineId,
  showOnSite,
}: {
  wineId: string
  showOnSite: boolean
}): Promise<WineMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('wines')
    .update({ show_on_site: showOnSite })
    .eq('id', wineId)
    .select(wineSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Update failed — no row returned.' }

  revalidateWinePages()
  return { wine: data as WineRecord }
}

export async function adminSetWineEditorsPick({
  wineId,
  editorsPick,
}: {
  wineId: string
  editorsPick: boolean
}): Promise<WineMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const { data, error } = await client
    .from('wines')
    .update({ editors_pick: editorsPick })
    .eq('id', wineId)
    .select(wineSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Update failed — no row returned.' }

  revalidateWinePages()
  return { wine: data as WineRecord }
}

export async function adminUploadWineImage(
  wineId: string,
  formData: FormData,
): Promise<WineMutationResult> {
  const access = await requireAdminAccess()
  if (!access.ok) return { error: access.error }

  if (!wineId?.trim()) return { error: 'Missing wine id.' }

  const { client, configError } = getAdminClient()
  if (!client) return { error: configError! }

  const file = formData.get('file')
  if (!(file instanceof File)) {
    return { error: 'No image file provided.' }
  }

  if (file.size <= 0) return { error: 'Empty file.' }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: `File too large (${file.size} bytes; max ${MAX_IMAGE_BYTES}).` }
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const validated = validateLocalImageBytes(bytes)
  if (!validated.ok) return { error: validated.error }

  const storagePath = wineImageStoragePath(wineId, validated.format.extension)

  // Remove sibling original.* objects so a format change does not leave orphans.
  const { data: existingObjects } = await client.storage.from(WINE_IMAGES_BUCKET).list(wineId, {
    limit: 50,
  })
  const stale = (existingObjects ?? [])
    .map((item) => item.name)
    .filter((name) => /^original\./i.test(name) && name !== `original.${validated.format.extension}`)
  if (stale.length > 0) {
    await client.storage
      .from(WINE_IMAGES_BUCKET)
      .remove(stale.map((name) => `${wineId}/${name}`))
  }

  const { error: uploadError } = await client.storage
    .from(WINE_IMAGES_BUCKET)
    .upload(storagePath, bytes, {
      contentType: validated.format.mime,
      upsert: true,
      cacheControl: '31536000',
    })

  if (uploadError) {
    return { error: `Upload failed: ${uploadError.message}` }
  }

  const { data, error } = await client
    .from('wines')
    .update({
      hosted_image_path: storagePath,
      image_migration_status: 'success',
      image_migration_error: null,
      image_migrated_at: new Date().toISOString(),
      // Manual upload is not from a retailer listing.
      image_source_listing_id: null,
    })
    .eq('id', wineId)
    .select(wineSelect)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Upload succeeded but wine update returned no row.' }

  revalidateWinePages()
  return { wine: data as WineRecord }
}
