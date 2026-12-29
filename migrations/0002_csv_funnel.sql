-- Dedicated site DB. No per-visit rows, paths, identifiers or event payloads.
CREATE TABLE IF NOT EXISTS csv_funnel_daily (
  day TEXT NOT NULL,
  release TEXT NOT NULL,
  event TEXT NOT NULL,
  surface TEXT NOT NULL,
  cta_kind TEXT NOT NULL DEFAULT '',
  hits INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day, release, event, surface, cta_kind)
) WITHOUT ROWID;

-- The idempotency key stays in the private billing ledger, never in analytics.
CREATE TABLE IF NOT EXISTS waffo_checkout_steps (
  ref TEXT NOT NULL REFERENCES waffo_intents(ref) ON DELETE CASCADE,
  step TEXT NOT NULL CHECK(step IN ('checkout_started', 'checkout_redirect')),
  release TEXT NOT NULL,
  PRIMARY KEY (ref, step)
) WITHOUT ROWID;
CREATE TRIGGER IF NOT EXISTS count_csv_checkout_step AFTER INSERT ON waffo_checkout_steps
BEGIN
  INSERT INTO csv_funnel_daily(day,release,event,surface)
  VALUES (date('now','+8 hours'), NEW.release, NEW.step, 'panel')
  ON CONFLICT(day,release,event,surface,cta_kind) DO UPDATE SET hits=hits+1;
END;
