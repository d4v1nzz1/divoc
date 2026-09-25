BEGIN;
SET LOCAL divoc.consolidation_write = 'on';
ALTER TYPE "ReservationEventType" ADD VALUE 'actual_service_at_changed';
ALTER TABLE reservations ADD COLUMN original_scheduled_at TIMESTAMP(3),
  ADD COLUMN original_schedule_source TEXT NOT NULL DEFAULT 'captured',
  ADD COLUMN actual_service_at TIMESTAMP(3);

-- Prior events remain available, but do not prove that no earlier unlogged
-- changes existed. Label legacy values honestly instead of inventing originals.
UPDATE reservations SET original_scheduled_at = scheduled_at,
  original_schedule_source = 'migration_baseline';

CREATE FUNCTION preserve_original_schedule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.original_scheduled_at := NEW.scheduled_at;
    NEW.original_schedule_source := 'captured';
  ELSIF NEW.original_scheduled_at IS DISTINCT FROM OLD.original_scheduled_at
     OR NEW.original_schedule_source IS DISTINCT FROM OLD.original_schedule_source THEN
    RAISE EXCEPTION 'ORIGINAL_SCHEDULE_IMMUTABLE: El horario original no puede modificarse';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'completed' AND
    (NEW.scheduled_at IS DISTINCT FROM OLD.scheduled_at OR NEW.scheduled_end_at IS DISTINCT FROM OLD.scheduled_end_at) THEN
    RAISE EXCEPTION 'COMPLETED_SCHEDULE_LOCKED: Registre el horario real';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER preserve_original_schedule BEFORE INSERT OR UPDATE ON reservations
  FOR EACH ROW EXECUTE FUNCTION preserve_original_schedule();
ALTER TABLE reservations ALTER COLUMN original_scheduled_at SET NOT NULL;
ALTER TABLE reservations ADD CONSTRAINT original_schedule_source_valid
  CHECK (original_schedule_source IN ('captured', 'migration_baseline'));

-- A factual correction after completion does not change the authorized route,
-- participants or financial allocations of a consolidation.
CREATE OR REPLACE FUNCTION protect_consolidated_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('divoc.consolidation_write', true) = 'on' THEN RETURN NEW; END IF;
  IF OLD.status = 'completed' AND NEW.status = 'completed'
    AND (to_jsonb(NEW) - ARRAY['updated_at','actual_service_at'])
      IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY['updated_at','actual_service_at']) THEN RETURN NEW; END IF;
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

COMMIT;
