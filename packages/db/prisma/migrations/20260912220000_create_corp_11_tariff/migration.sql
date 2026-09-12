-- Create CORP 11 with the approved five-unit tariff.
-- All disposition services are intentionally editable N/A cells.
DO $$
DECLARE
  corp_id UUID;
BEGIN
  SELECT "id" INTO corp_id FROM "rate_groups" WHERE "name" = 'CORP 11';

  IF corp_id IS NULL THEN
    corp_id := gen_random_uuid();
    INSERT INTO "rate_groups" ("id", "name", "notes", "created_at", "updated_at")
    VALUES (corp_id, 'CORP 11', 'Tarifario corporativo CORP 11 · 2026.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  END IF;

  DELETE FROM "tariff_rates"
  WHERE "rate_group_id" = corp_id AND "currency" = 'MXN';

  INSERT INTO "tariff_rates" (
    "id", "rate_group_id", "vehicle_class", "service_type", "currency", "amount", "updated_at"
  ) VALUES
    (gen_random_uuid(), corp_id, 'sedan', 'local_cd_juarez', 'MXN', 1433.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'local_el_paso', 'MXN', 1576.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_regular', 'MXN', 2896.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_express', 'MXN', 3500.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'waiting_hour', 'MXN', 305.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'suv', 'local_cd_juarez', 'MXN', 1737.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'local_el_paso', 'MXN', 3217.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_regular', 'MXN', 3325.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_express', 'MXN', 3772.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'waiting_hour', 'MXN', 305.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_s', 'local_cd_juarez', 'MXN', 2463.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'local_el_paso', 'MXN', 2626.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_regular', 'MXN', 3650.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_express', 'MXN', 4098.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_m', 'local_cd_juarez', 'MXN', 2463.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'local_el_paso', 'MXN', 2626.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_regular', 'MXN', 3650.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_express', 'MXN', 4098.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_l', 'local_cd_juarez', 'MXN', 3025.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'local_el_paso', 'MXN', 3233.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_regular', 'MXN', 4179.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_express', 'MXN', 5055.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP);
END $$;
