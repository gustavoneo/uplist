CREATE TABLE public.central_renewal_state (id boolean PRIMARY KEY DEFAULT true CHECK (id), renewals_enabled boolean NOT NULL DEFAULT true, observed_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.central_renewal_state TO authenticated;
GRANT ALL ON public.central_renewal_state TO service_role;
ALTER TABLE public.central_renewal_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY renewal_state_read ON public.central_renewal_state FOR SELECT TO authenticated USING (true);
INSERT INTO public.central_renewal_state(id,renewals_enabled) VALUES(true,true);
CREATE FUNCTION public.central_set_renewals(_enabled boolean,_observed_at timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Acesso negado.'; END IF;
 UPDATE public.central_renewal_state SET renewals_enabled=_enabled, observed_at=_observed_at, updated_at=now() WHERE id=true AND observed_at<=_observed_at;
END $$;
REVOKE ALL ON FUNCTION public.central_set_renewals(boolean,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.central_set_renewals(boolean,timestamptz) TO service_role;
CREATE FUNCTION public.central_assert_renewals() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE enabled boolean; BEGIN
 SELECT renewals_enabled INTO enabled FROM public.central_renewal_state WHERE id=true FOR SHARE;
 IF enabled=false THEN RAISE EXCEPTION 'Renovações desativadas pelo administrador.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.central_assert_renewals() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.central_assert_renewals() TO authenticated,service_role;
CREATE FUNCTION public.central_guard_expiry() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.valid_until IS NOT NULL AND (OLD.valid_until IS NULL OR NEW.valid_until>OLD.valid_until) THEN PERFORM public.central_assert_renewals(); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.central_guard_expiry() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER central_guard_commercial_expiry BEFORE UPDATE OF valid_until ON public.reseller_accounts FOR EACH ROW EXECUTE FUNCTION public.central_guard_expiry();
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.reseller_client_request_pix(text,uuid)'::regprocedure) INTO definition;
 IF position(E'BEGIN\n' in definition)=0 THEN RAISE EXCEPTION 'Formato inesperado da cobrança'; END IF;
 definition:=replace(definition,E'BEGIN\n',E'BEGIN\n PERFORM public.central_assert_renewals();\n');
 EXECUTE definition;
END $$;