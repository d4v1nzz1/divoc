-- Normalize the CORP 10 MXN tariff against the approved five-unit grid.
-- Existing USD rates are preserved because they are outside the supplied table.
DO $$
DECLARE
  corp_id UUID;
BEGIN
  SELECT "id" INTO corp_id FROM "rate_groups" WHERE "name" = 'CORP 10';

  IF corp_id IS NULL THEN
    corp_id := gen_random_uuid();
    INSERT INTO "rate_groups" ("id", "name", "notes", "created_at", "updated_at")
    VALUES (corp_id, 'CORP 10', 'Tarifario corporativo CORP 10.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  END IF;

  DELETE FROM "tariff_rates"
  WHERE "rate_group_id" = corp_id AND "currency" = 'MXN';

  INSERT INTO "tariff_rates" (
    "id", "rate_group_id", "vehicle_class", "service_type", "currency", "amount", "updated_at"
  ) VALUES
    (gen_random_uuid(), corp_id, 'sedan', 'local_cd_juarez', 'MXN', 1033.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'local_el_paso', 'MXN', 1176.50, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_regular', 'MXN', 2496.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'cruce_express', 'MXN', 3100.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'waiting_hour', 'MXN', 305.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_8h', 'MXN', 7300.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'sedan', 'disposicion_12h', 'MXN', 11000.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'suv', 'local_cd_juarez', 'MXN', 1337.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'local_el_paso', 'MXN', 2817.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_regular', 'MXN', 2925.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'cruce_express', 'MXN', 3372.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'waiting_hour', 'MXN', 305.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_8h', 'MXN', 8600.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'suv', 'disposicion_12h', 'MXN', 12900.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_s', 'local_cd_juarez', 'MXN', 2063.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'local_el_paso', 'MXN', 2226.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_regular', 'MXN', 3250.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'cruce_express', 'MXN', 3698.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_8h', 'MXN', 9100.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_s', 'disposicion_12h', 'MXN', 13600.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_m', 'local_cd_juarez', 'MXN', 2063.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'local_el_paso', 'MXN', 2226.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_regular', 'MXN', 3250.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'cruce_express', 'MXN', 3698.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_8h', 'MXN', 9100.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_m', 'disposicion_12h', 'MXN', 13600.00, CURRENT_TIMESTAMP),

    (gen_random_uuid(), corp_id, 'van_l', 'local_cd_juarez', 'MXN', 2625.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'local_el_paso', 'MXN', 2833.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_regular', 'MXN', 3779.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'cruce_express', 'MXN', 4655.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'waiting_hour', 'MXN', 407.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_8h', 'MXN', 10000.00, CURRENT_TIMESTAMP),
    (gen_random_uuid(), corp_id, 'van_l', 'disposicion_12h', 'MXN', 15000.00, CURRENT_TIMESTAMP);
END $$;
