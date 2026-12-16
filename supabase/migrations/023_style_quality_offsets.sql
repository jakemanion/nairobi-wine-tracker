-- Per-style quality modifiers applied at read time (not baked into wines.quality_rating).

CREATE TABLE IF NOT EXISTS public.style_quality_offsets (
  style text PRIMARY KEY,
  "offset" numeric NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT style_quality_offsets_offset_range CHECK (
    "offset" >= -5
    AND "offset" <= 5
    AND ("offset" * 4) = trunc("offset" * 4)
  )
);

COMMENT ON TABLE public.style_quality_offsets IS
  'Admin-editable per-style modifiers added to calculated quality_rating at read time.';
COMMENT ON COLUMN public.style_quality_offsets.style IS
  'Wine style / type label, e.g. Sweet Red.';
COMMENT ON COLUMN public.style_quality_offsets."offset" IS
  'Stars to add (or subtract) from calculated quality; 0.25 steps, -5..5.';

INSERT INTO public.style_quality_offsets (style, "offset") VALUES
  ('Red', 0),
  ('White', 0),
  ('Rosé', 0),
  ('Sparkling', 0),
  ('Sweet Red', 0),
  ('Sweet White', 0),
  ('Sweet Rosé', 0),
  ('Desert Wine', 0)
ON CONFLICT (style) DO UPDATE
SET "offset" = EXCLUDED."offset",
    updated_at = now();

ALTER TABLE public.style_quality_offsets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read style quality offsets" ON public.style_quality_offsets;
CREATE POLICY "Anyone can read style quality offsets"
ON public.style_quality_offsets
FOR SELECT
TO anon, authenticated
USING (true);

-- Writes are admin-only via service role (bypasses RLS).
