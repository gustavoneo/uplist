DROP POLICY IF EXISTS "Signed in settings read" ON public.admin_area_settings;
CREATE POLICY "Signed in settings read" ON public.admin_area_settings FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
REVOKE ALL ON public.admin_area_settings FROM anon;