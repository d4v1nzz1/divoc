-- Normalize CORP 7 against the approved five-unit grid.
-- Disposición waiting time is intentionally an editable N/A cell.
DO $$
DECLARE
  corp_id UUID;
BEGIN
  SELECT "id" INTO corp_id FROM "rate_groups" WHERE "name" = 'CORP 7';

  IF corp_id IS NULL THEN
    corp_id := gen_random_uuid();
    INSERT INTO "rate_groups" ("id", "name", "notes", "created_at", "updated_at")
    VALUES (corp_id, 'CORP 7', 'Tarifario corporativo CORP 7.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  END IF;

  DELETE FROM "tariff_rates"
  WHERE "rate_group_id" = corp_id AND "currency" = 'MXN';

  INSERT INTO "tariff_rates" (
    "id", "rate_group_id", "vehicle_class", "service_type", "currency", "amount", "updated_at"
  ) VALUES
    (gen_random_uuid(), corp_id, 'sedan', 'local_cd_juarez', 'MXN', 600.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'local_el_paso', 'MXN', 897.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_regular', 'MXN', 1930.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_express', 'MXN', 2437.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'waiting_hour', 'MXN', 290.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_8h', 'MXN', 6800.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_12h', 'MXN', 9000.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'suv', 'local_cd_juarez', 'MXN', 955.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'local_el_paso', 'MXN', 1092.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_regular', 'MXN', 2437.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_express', 'MXN', 2866.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'waiting_hour', 'MXN', 290.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_8h', 'MXN', 8200.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_12h', 'MXN', 10200.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_s', 'local_cd_juarez', 'MXN', 1287.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'local_el_paso', 'MXN', 1443.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_regular', 'MXN', 2749.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_express', 'MXN', 3178.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'waiting_hour', 'MXN', 390.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_8h', 'MXN', 8600.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_12h', 'MXN', 10600.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_m', 'local_cd_juarez', 'MXN', 1287.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'local_el_paso', 'MXN', 1443.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_regular', 'MXN', 2749.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_express', 'MXN', 3178.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'waiting_hour', 'MXN', 390.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_8h', 'MXN', 8600.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_12h', 'MXN', 10600.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_l', 'local_cd_juarez', 'MXN', 1443.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'local_el_paso', 'MXN', 1657.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_regular', 'MXN', 3256.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_express', 'MXN', 4095.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'waiting_hour', 'MXN', 390.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_8h', 'MXN', 9400.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_12h', 'MXN', 11900.00, CURRENT_TIMESTAMP);
END $$;
