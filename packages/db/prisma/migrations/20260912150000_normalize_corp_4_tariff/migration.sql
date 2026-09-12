-- Normalize CORP 4 against the approved five-unit, eight-service grid.
DO $$
DECLARE
  corp_id UUID;
BEGIN
  SELECT "id" INTO corp_id FROM "rate_groups" WHERE "name" = 'CORP 4';

  IF corp_id IS NULL THEN
    corp_id := gen_random_uuid();
    INSERT INTO "rate_groups" ("id", "name", "notes", "created_at", "updated_at")
    VALUES (corp_id, 'CORP 4', 'Tarifario corporativo CORP 4.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  END IF;

  DELETE FROM "tariff_rates"
  WHERE "rate_group_id" = corp_id AND "currency" = 'MXN';

  INSERT INTO "tariff_rates" (
    "id", "rate_group_id", "vehicle_class", "service_type", "currency", "amount", "updated_at"
  ) VALUES
    (gen_random_uuid(), corp_id, 'sedan', 'local_cd_juarez', 'MXN', 814.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'local_el_paso', 'MXN', 1079.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_regular', 'MXN', 2117.31, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_express', 'MXN', 2585.51, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'waiting_hour', 'MXN', 244.34, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_8h', 'MXN', 6500.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_12h', 'MXN', 9750.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_waiting_hour', 'MXN', 500.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'suv', 'local_cd_juarez', 'MXN', 936.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'local_el_paso', 'MXN', 1080.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_regular', 'MXN', 2585.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_express', 'MXN', 3053.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'waiting_hour', 'MXN', 244.34, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_8h', 'MXN', 7850.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_12h', 'MXN', 11758.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_waiting_hour', 'MXN', 500.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_s', 'local_cd_juarez', 'MXN', 1425.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'local_el_paso', 'MXN', 1648.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_regular', 'MXN', 2829.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_express', 'MXN', 3298.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'waiting_hour', 'MXN', 610.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_8h', 'MXN', 8200.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_12h', 'MXN', 11758.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_waiting_hour', 'MXN', 700.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_m', 'local_cd_juarez', 'MXN', 1425.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'local_el_paso', 'MXN', 1648.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_regular', 'MXN', 2829.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_express', 'MXN', 3298.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'waiting_hour', 'MXN', 610.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_8h', 'MXN', 8200.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_12h', 'MXN', 11758.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_waiting_hour', 'MXN', 700.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_l', 'local_cd_juarez', 'MXN', 3868.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'local_el_paso', 'MXN', 4030.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_regular', 'MXN', 4723.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_express', 'MXN', 5191.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'waiting_hour', 'MXN', 610.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_8h', 'MXN', 9000.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_12h', 'MXN', 13494.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_waiting_hour', 'MXN', 700.00, CURRENT_TIMESTAMP);
END $$;
