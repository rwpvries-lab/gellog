-- The "salon-logos" bucket (public=true) has never had any storage.objects
-- RLS policies, so every upload attempt has silently failed since launch.
-- Uploads are written to `${salon_profiles.place_id}/${timestamp}.webp`
-- (see DashboardClient.tsx), so ownership is established by joining the
-- folder prefix against salon_profiles.place_id and checking owner_id.

CREATE POLICY "Owners insert own salon logo"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'salon-logos'
  AND EXISTS (
    SELECT 1 FROM public.salon_profiles sp
    WHERE sp.place_id = (storage.foldername(objects.name))[1]
      AND sp.is_claimed = true
      AND sp.owner_id = auth.uid()
  )
);

CREATE POLICY "Public can view salon logos"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'salon-logos');
