-- Prix moyen au m³ affiché sur le profil public des professionnels.
ALTER TABLE public.pro_profiles
  ADD COLUMN IF NOT EXISTS price_per_m3 numeric(7, 2);

ALTER TABLE public.pro_profiles
  DROP CONSTRAINT IF EXISTS pro_profiles_price_per_m3_range;
ALTER TABLE public.pro_profiles
  ADD CONSTRAINT pro_profiles_price_per_m3_range
  CHECK (price_per_m3 IS NULL OR (price_per_m3 >= 20 AND price_per_m3 <= 500));

-- Lecture publique et minimale : uniquement les profils publiés qui ont renseigné un prix.
CREATE OR REPLACE FUNCTION public.list_public_pro_prices()
RETURNS TABLE (slug text, price_per_m3 numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.public_slug, p.price_per_m3
  FROM public.pro_profiles p
  WHERE p.public_enabled = true
    AND p.public_slug IS NOT NULL
    AND p.price_per_m3 IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.list_public_pro_prices() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_pro_prices() TO anon, authenticated, service_role;
