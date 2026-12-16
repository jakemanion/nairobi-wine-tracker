import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VIVINO_STAR_LOOKUP,
  applyStyleQualityOffset,
  clampQualityStars,
  effectiveQualityRating,
  isValidQualityOverride,
  isValidStyleQualityOffset,
  styleOffsetsToTable,
  vivinoToQualityRating,
} from '@/lib/ratings/quality-rating'

describe('vivinoToQualityRating', () => {
  it('returns null for missing values', () => {
    expect(vivinoToQualityRating(null)).toBeNull()
    expect(vivinoToQualityRating(undefined)).toBeNull()
    expect(vivinoToQualityRating(Number.NaN)).toBeNull()
  })

  it('maps ≤3 to 0', () => {
    expect(vivinoToQualityRating(3)).toBe(0)
    expect(vivinoToQualityRating(2.5)).toBe(0)
  })

  it('uses the default lookup table', () => {
    expect(vivinoToQualityRating(3.5)).toBe(3)
    expect(vivinoToQualityRating(4.0)).toBe(4.25)
    expect(vivinoToQualityRating(4.3)).toBe(5)
  })

  it('respects a custom lookup table', () => {
    expect(vivinoToQualityRating(3.5, { '3.5': 1.5 })).toBe(1.5)
  })
})

describe('clampQualityStars / style offsets', () => {
  it('clamps and snaps to 0.25 steps', () => {
    expect(clampQualityStars(4.1)).toBe(4)
    expect(clampQualityStars(4.2)).toBe(4.25)
    expect(clampQualityStars(-1)).toBe(0)
    expect(clampQualityStars(6)).toBe(5)
  })

  it('validates style offsets', () => {
    expect(isValidStyleQualityOffset(0)).toBe(true)
    expect(isValidStyleQualityOffset(-0.5)).toBe(true)
    expect(isValidStyleQualityOffset(1.25)).toBe(true)
    expect(isValidStyleQualityOffset(-5)).toBe(true)
    expect(isValidStyleQualityOffset(5.25)).toBe(false)
    expect(isValidStyleQualityOffset(0.1)).toBe(false)
  })

  it('applies style offset case-insensitively', () => {
    const table = styleOffsetsToTable([{ style: 'Sweet Red', offset: -0.5 }])
    expect(applyStyleQualityOffset(4, 'Sweet Red', table)).toBe(3.5)
    expect(applyStyleQualityOffset(4, 'sweet red', table)).toBe(3.5)
    expect(applyStyleQualityOffset(4, 'Red', table)).toBe(4)
    expect(applyStyleQualityOffset(0.25, 'Sweet Red', table)).toBe(0)
  })
})

describe('effectiveQualityRating', () => {
  const sweetOffsets = styleOffsetsToTable([{ style: 'Sweet Red', offset: -0.5 }])

  it('prefers override when set (no style modifier)', () => {
    expect(
      effectiveQualityRating(
        {
          quality_rating: 4,
          quality_rating_override: 2.5,
          style: 'Sweet Red',
        },
        sweetOffsets,
      ),
    ).toBe(2.5)
  })

  it('falls back to calculated without offsets', () => {
    expect(
      effectiveQualityRating({
        quality_rating: 4,
        quality_rating_override: null,
      }),
    ).toBe(4)
  })

  it('adds style offset to calculated rating', () => {
    expect(
      effectiveQualityRating(
        {
          quality_rating: 4,
          quality_rating_override: null,
          style: 'Sweet Red',
        },
        sweetOffsets,
      ),
    ).toBe(3.5)
  })

  it('uses 0 offset when style is missing from the table', () => {
    expect(
      effectiveQualityRating(
        {
          quality_rating: 4,
          quality_rating_override: null,
          style: 'White',
        },
        sweetOffsets,
      ),
    ).toBe(4)
  })
})

describe('isValidQualityOverride', () => {
  it('allows null and 0.25 steps', () => {
    expect(isValidQualityOverride(null)).toBe(true)
    expect(isValidQualityOverride(0)).toBe(true)
    expect(isValidQualityOverride(3.25)).toBe(true)
    expect(isValidQualityOverride(5)).toBe(true)
  })

  it('rejects out of range or non-step values', () => {
    expect(isValidQualityOverride(-0.25)).toBe(false)
    expect(isValidQualityOverride(5.25)).toBe(false)
    expect(isValidQualityOverride(3.1)).toBe(false)
  })
})

describe('DEFAULT_VIVINO_STAR_LOOKUP', () => {
  it('includes the seeded keys', () => {
    expect(DEFAULT_VIVINO_STAR_LOOKUP['3.0']).toBe(0)
    expect(DEFAULT_VIVINO_STAR_LOOKUP['5.0']).toBe(5)
  })
})
