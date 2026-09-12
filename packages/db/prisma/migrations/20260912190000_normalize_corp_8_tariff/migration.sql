-- Normalize CORP 8 against the approved five-unit grid.
-- All disposition services are intentionally editable N/A cells.
DO $$
DECLARE
  corp_id UUID;
BEGIN
  SELECT "id" INTO corp_id FROM "rate_groups" WHERE "name" = 'CORP 8';

  IF corp_id IS NULL THEN
    corp_id := gen_random_uuid();
    INSERT INTO "rate_groups" ("id", "name", "notes", "created_at", "updated_at")
    VALUES (corp_id, 'CORP 8', 'Tarifario corporativo CORP 8.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  END IF;

  DELETE FROM "tariff_rates"
  WHERE "rate_group_id" = corp_id AND "currency" = 'MXN';

  INSERT INTO "tariff_rates" (
    "id", "rate_group_id", "vehicle_class", "service_type", "currency", "amount", "updated_at"
  ) VALUES
    (gen_random_uuid(), corp_id, 'sedan', 'local_cd_juarez', 'MXN', 781.75, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'local_el_paso', 'MXN', 922.06, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_regular', 'MXN', 1984.44, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_express', 'MXN', 2505.60, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'waiting_hour', 'MXN', 292.50, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'suv', 'local_cd_juarez', 'MXN', 982.20, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'local_el_paso', 'MXN', 1122.51, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_regular', 'MXN', 2505.60, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_express', 'MXN', 2946.59, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'waiting_hour', 'MXN', 292.50, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_s', 'local_cd_juarez', 'MXN', 1322.96, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'local_el_paso', 'MXN', 1483.32, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_regular', 'MXN', 2826.32, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_express', 'MXN', 3267.30, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'waiting_hour', 'MXN', 390.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_m', 'local_cd_juarez', 'MXN', 1322.96, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'local_el_paso', 'MXN', 1483.32, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_regular', 'MXN', 2826.32, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_express', 'MXN', 3267.30, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'waiting_hour', 'MXN', 390.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_l', 'local_cd_juarez', 'MXN', 1483.32, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'local_el_paso', 'MXN', 1730.43, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_regular', 'MXN', 3347.48, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_express', 'MXN', 4209.41, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'waiting_hour', 'MXN', 390.00, CURRENT_TIMESTAMP);
END $$;
