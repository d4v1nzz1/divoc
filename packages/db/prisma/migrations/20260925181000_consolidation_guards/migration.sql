ALTER TABLE reservation_stops ADD COLUMN source_stop_id UUID;
CREATE INDEX reservations_consolidation_id_idx ON reservations(consolidation_id);
ALTER TABLE consolidations ADD CONSTRAINT consolidations_total_nonnegative CHECK (total >= 0);
ALTER TABLE consolidations ADD CONSTRAINT consolidations_status_valid CHECK (status IN ('active', 'closed', 'reversed'));
ALTER TABLE consolidation_participations ADD CONSTRAINT consolidation_participation_values CHECK (passengers > 0 AND amount >= 0);

-- Old editing endpoints cannot silently change an approved consolidation, even
-- when their validation raced confirmation. Only the atomic consolidation write
-- path opts in, with a setting scoped to the current database transaction.
CREATE FUNCTION protect_consolidated_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('divoc.consolidation_write', true) = 'on' THEN RETURN NEW; END IF;
  IF OLD.consolidation_id IS NOT NULL THEN
    IF (to_jsonb(NEW) - ARRAY['updated_at','internal_notes','passenger_token_expires_at'])
        IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['updated_at','internal_notes','passenger_token_expires_at']) THEN
      RAISE EXCEPTION 'CONSOLIDATION_LOCKED: Gestione el tramo desde Consolidar traslados';
    END IF;
  ELSIF OLD.operation_only THEN
    IF (to_jsonb(NEW) - ARRAY['updated_at','internal_notes','driver_confirmed_at','status','operational_status','started_at','completed_at'])
        IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['updated_at','internal_notes','driver_confirmed_at','status','operational_status','started_at','completed_at']) THEN
      RAISE EXCEPTION 'CONSOLIDATION_LOCKED: El viaje tiene condiciones autorizadas';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND EXISTS (SELECT 1 FROM consolidations WHERE operation_reservation_id = OLD.id AND status <> 'active') THEN
      RAISE EXCEPTION 'CONSOLIDATION_LOCKED: Consolidacion cerrada o deshecha';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_consolidated_reservation BEFORE UPDATE ON reservations FOR EACH ROW EXECUTE FUNCTION protect_consolidated_reservation();

CREATE FUNCTION protect_consolidated_close() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM reservations WHERE id = NEW.reservation_id AND operation_only) THEN
    RAISE EXCEPTION 'CONSOLIDATION_LOCKED: El viaje operativo no admite un cargo adicional';
  END IF;
  IF current_setting('divoc.consolidation_write', true) IS DISTINCT FROM 'on'
    AND EXISTS (SELECT 1 FROM reservations WHERE id = NEW.reservation_id AND consolidation_id IS NOT NULL) THEN
    RAISE EXCEPTION 'CONSOLIDATION_LOCKED: Use el cierre conjunto';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_consolidated_close BEFORE INSERT ON services FOR EACH ROW EXECUTE FUNCTION protect_consolidated_close();

CREATE FUNCTION protect_consolidated_manifest() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_id uuid;
BEGIN
  IF current_setting('divoc.consolidation_write', true) = 'on' THEN RETURN COALESCE(NEW, OLD); END IF;
  target_id := COALESCE(NEW.reservation_id, OLD.reservation_id);
  IF EXISTS (SELECT 1 FROM reservations WHERE id = target_id AND (consolidation_id IS NOT NULL OR operation_only)) THEN
    IF TG_TABLE_NAME = 'reservation_stops' AND TG_OP = 'UPDATE' THEN
      IF (to_jsonb(NEW) - ARRAY['status','arrived_at','completed_at']) IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','arrived_at','completed_at']) THEN RETURN NEW; END IF;
    END IF;
    RAISE EXCEPTION 'CONSOLIDATION_LOCKED: El manifiesto y la ruta estan autorizados';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER protect_consolidated_manifest BEFORE INSERT OR UPDATE OR DELETE ON reservation_passengers FOR EACH ROW EXECUTE FUNCTION protect_consolidated_manifest();
CREATE TRIGGER protect_consolidated_stops BEFORE INSERT OR UPDATE OR DELETE ON reservation_stops FOR EACH ROW EXECUTE FUNCTION protect_consolidated_manifest();
