DROP POLICY IF EXISTS "Read images of published announcements" ON storage.objects;
CREATE POLICY "Owner reads announcement images" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'announcement-images' AND public.is_uplist_owner());