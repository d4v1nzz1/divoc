-- Normalize the CORP 5 MXN tariff against the approved five-unit grid.
-- Existing USD rates are preserved because they are outside the supplied table.
DO $$
DECLARE
  corp_id UUID;
BEGIN
  SELECT "id" INTO corp_id FROM "rate_groups" WHERE "name" = 'CORP 5';

  IF corp_id IS NULL THEN
    corp_id := gen_random_uuid();
    INSERT INTO "rate_groups" ("id", "name", "notes", "created_at", "updated_at")
    VALUES (corp_id, 'CORP 5', 'Tarifario corporativo CORP 5.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  END IF;

  DELETE FROM "tariff_rates"
  WHERE "rate_group_id" = corp_id AND "currency" = 'MXN';

  INSERT INTO "tariff_rates" (
    "id", "rate_group_id", "vehicle_class", "service_type", "currency", "amount", "updated_at"
  ) VALUES
    (gen_random_uuid(), corp_id, 'sedan', 'local_cd_juarez', 'MXN', 793.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'local_el_paso', 'MXN', 936.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_regular', 'MXN', 2015.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_express', 'MXN', 2544.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'waiting_hour', 'MXN', 305.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_8h', 'MXN', 6800.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_12h', 'MXN', 9000.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'suv', 'local_cd_juarez', 'MXN', 997.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'local_el_paso', 'MXN', 1140.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_regular', 'MXN', 2544.75, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_express', 'MXN', 2992.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'waiting_hour', 'MXN', 305.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_8h', 'MXN', 8200.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_12h', 'MXN', 10200.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_s', 'local_cd_juarez', 'MXN', 1343.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'local_el_paso', 'MXN', 1506.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_regular', 'MXN', 2870.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_express', 'MXN', 3318.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_8h', 'MXN', 8600.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_12h', 'MXN', 10600.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_m', 'local_cd_juarez', 'MXN', 1343.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'local_el_paso', 'MXN', 1506.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_regular', 'MXN', 2870.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_express', 'MXN', 3318.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_8h', 'MXN', 8600.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_12h', 'MXN', 10600.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_l', 'local_cd_juarez', 'MXN', 1506.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'local_el_paso', 'MXN', 1730.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_regular', 'MXN', 3399.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_express', 'MXN', 4275.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_8h', 'MXN', 9400.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_12h', 'MXN', 11900.00, CURRENT_TIMESTAMP);
END $$;
