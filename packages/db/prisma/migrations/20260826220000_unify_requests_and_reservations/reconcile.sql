-- Read-only production reconciliation after the expand/backfill/switch deploy.
-- Every query should return either business counts or zero anomalies.

SELECT status, origin, COUNT(*) AS requests
FROM reservation_requests
GROUP BY status, origin
ORDER BY status, origin;

SELECT rr.folio AS request_folio, COUNT(r.id) AS active_rsv_segments
FROM reservation_requests rr
LEFT JOIN reservations r
  ON r.source_request_id = rr.id
 AND r.request_draft = false
 AND r.archived_at IS NULL
GROUP BY rr.id, rr.folio
ORDER BY rr.folio;

-- Expected: 0. Digital drafts must never leak into operational queries.
SELECT COUNT(*) AS active_sol_reservation_anomalies
FROM reservations
WHERE archived_at IS NULL
  AND request_draft = false
  AND folio LIKE 'SOL-%'
  AND status IN ('pending', 'confirmed', 'assigned', 'in_progress');

-- Expected: 0. Every converted request must own at least one active RSV.
SELECT COUNT(*) AS converted_requests_without_rsv
FROM reservation_requests rr
WHERE rr.status = 'converted'
  AND NOT EXISTS (
    SELECT 1
    FROM reservations r
    WHERE r.source_request_id = rr.id
      AND r.request_draft = false
      AND r.archived_at IS NULL
      AND r.folio LIKE 'RSV-%'
  );

-- Expected: 0. Every active RSV created from a SOL must retain its request.
SELECT COUNT(*) AS orphaned_digital_rsv
FROM reservations r
LEFT JOIN reservation_requests rr ON rr.id = r.source_request_id
WHERE r.source_request_id IS NOT NULL
  AND r.request_draft = false
  AND r.archived_at IS NULL
  AND rr.id IS NULL;

-- Expected: 0. A converted request cannot have only a partial segment mapping.
SELECT COUNT(*) AS partial_conversions
FROM reservation_requests rr
WHERE rr.status = 'converted'
  AND (SELECT COUNT(*) FROM reservation_request_segments s WHERE s.reservation_request_id = rr.id)
    <> (SELECT COUNT(*) FROM reservations r WHERE r.source_request_id = rr.id AND r.request_draft = false AND r.archived_at IS NULL);

-- Expected: 0. At most one delivered, unused acceptance link may remain active.
SELECT COUNT(*) AS quotes_with_multiple_active_acceptance_links
FROM (
  SELECT quote_id
  FROM quote_deliveries
  WHERE status = 'sent'
    AND acceptance_token_hash IS NOT NULL
    AND acceptance_token_used_at IS NULL
    AND acceptance_token_revoked_at IS NULL
    AND acceptance_token_expires_at > NOW()
  GROUP BY quote_id
  HAVING COUNT(*) > 1
) anomalies;

-- Expected: 0. A consumed link and its accepted quote are committed together.
SELECT COUNT(*) AS consumed_links_without_accepted_quote
FROM quote_deliveries d
JOIN service_quotes q ON q.id = d.quote_id
WHERE d.acceptance_token_used_at IS NOT NULL
  AND q.status <> 'accepted';

-- Expected: 0. Email-link evidence must identify the consumed delivery.
SELECT COUNT(*) AS email_acceptances_without_consumed_link
FROM service_quotes q
WHERE q.status = 'accepted'
  AND q.acceptance_source = 'email_link'
  AND NOT EXISTS (
    SELECT 1 FROM quote_deliveries d
    WHERE d.quote_id = q.id
      AND d.acceptance_token_used_at IS NOT NULL
  );

-- Expected: 0. Hashes are fixed-width lowercase SHA-256; no raw token is stored.
SELECT COUNT(*) AS malformed_acceptance_token_hashes
FROM quote_deliveries
WHERE acceptance_token_hash IS NOT NULL
  AND acceptance_token_hash !~ '^[0-9a-f]{64}$';

-- Expected: 0. A digital quote acceptance and SOL conversion are atomic.
SELECT COUNT(*) AS accepted_digital_quotes_without_conversion
FROM service_quotes q
JOIN reservation_requests rr ON rr.itinerary_id = q.itinerary_id
WHERE q.status = 'accepted'
  AND rr.status <> 'converted';

-- Targeted historical verification: canonical SOL plus searchable alias.
SELECT rr.folio AS canonical_folio, a.folio AS searchable_alias, rr.status,
       s.draft_authorized_amount, s.draft_authorized_payment_method,
       r.folio AS resulting_rsv, r.status AS resulting_status
FROM reservation_requests rr
LEFT JOIN reservation_request_folio_aliases a ON a.reservation_request_id = rr.id
LEFT JOIN reservation_request_segments s ON s.reservation_request_id = rr.id
LEFT JOIN reservations r ON r.source_request_id = rr.id AND r.request_draft = false AND r.archived_at IS NULL
WHERE rr.folio = 'SOL-20260826-0002'
   OR a.folio = 'SOL-202608-000031';
