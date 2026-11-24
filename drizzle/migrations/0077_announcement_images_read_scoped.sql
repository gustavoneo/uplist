DROP POLICY IF EXISTS "Signed-in users read announcement images" ON storage.objects;
CREATE POLICY "Read images of published announcements" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'announcement-images' AND (
    public.is_uplist_owner()
    OR EXISTS (SELECT 1 FROM public.admin_announcements a WHERE a.image_url = storage.objects.name AND a.published)
  )
);