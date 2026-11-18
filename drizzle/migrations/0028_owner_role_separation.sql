ALTER TABLE public.user_roles DROP CONSTRAINT user_roles_role_check;
UPDATE public.user_roles SET role = 'owner' WHERE user_id = 'b4917222-5f7a-4360-a296-24e8dbace6d6' AND role = 'master';
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_role_check CHECK (role = 'owner');

CREATE OR REPLACE FUNCTION public.is_uplist_owner()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'owner') $$;

CREATE OR REPLACE FUNCTION public.is_uplist_master()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.is_uplist_owner() $$;
COMMENT ON FUNCTION public.is_uplist_master() IS 'DEPRECATED name: platform administration, true only for OWNER. Commercial masters never pass.';