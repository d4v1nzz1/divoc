-- Normalize CORP 3 against the approved five-unit grid.
-- Disposición 8 hrs is intentionally omitted and displayed as an editable N/A cell.
DO $$
DECLARE
  corp_id UUID;
BEGIN
  SELECT "id" INTO corp_id FROM "rate_groups" WHERE "name" = 'CORP 3';

  IF corp_id IS NULL THEN
    corp_id := gen_random_uuid();
    INSERT INTO "rate_groups" ("id", "name", "notes", "created_at", "updated_at")
    VALUES (corp_id, 'CORP 3', 'Tarifario corporativo CORP 3.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  END IF;

  DELETE FROM "tariff_rates"
  WHERE "rate_group_id" = corp_id AND "currency" = 'MXN';

  INSERT INTO "tariff_rates" (
    "id", "rate_group_id", "vehicle_class", "service_type", "currency", "amount", "updated_at"
  ) VALUES
    (gen_random_uuid(), corp_id, 'sedan', 'local_cd_juarez', 'MXN', 858.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'local_el_paso', 'MXN', 1131.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_regular', 'MXN', 2223.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_express', 'MXN', 2671.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'waiting_hour', 'MXN', 292.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_12h', 'MXN', 9750.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_waiting_hour', 'MXN', 600.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'suv', 'local_cd_juarez', 'MXN', 975.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'local_el_paso', 'MXN', 1228.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_regular', 'MXN', 2710.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_express', 'MXN', 3217.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'waiting_hour', 'MXN', 292.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_12h', 'MXN', 11758.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_waiting_hour', 'MXN', 600.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_s', 'local_cd_juarez', 'MXN', 1501.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'local_el_paso', 'MXN', 1735.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_regular', 'MXN', 2983.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_express', 'MXN', 3471.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'waiting_hour', 'MXN', 585.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_12h', 'MXN', 11758.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_waiting_hour', 'MXN', 700.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_m', 'local_cd_juarez', 'MXN', 1501.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'local_el_paso', 'MXN', 1735.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_regular', 'MXN', 2983.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_express', 'MXN', 3471.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'waiting_hour', 'MXN', 585.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_12h', 'MXN', 11758.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_waiting_hour', 'MXN', 700.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_l', 'local_cd_juarez', 'MXN', 1599.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'local_el_paso', 'MXN', 1833.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_regular', 'MXN', 3588.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_express', 'MXN', 4504.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'waiting_hour', 'MXN', 585.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_12h', 'MXN', 25350.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_waiting_hour', 'MXN', 700.00, CURRENT_TIMESTAMP);
END $$;
