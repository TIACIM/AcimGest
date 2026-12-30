CREATE OR REPLACE FUNCTION acim_limit_active_objectives() RETURNS trigger AS $$
DECLARE
  active_count integer;
BEGIN
  IF NEW.status NOT IN ('approved', 'active') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.department_id::text || ':' || NEW.cycle_id::text, 0));

  SELECT count(*) INTO active_count
  FROM objectives
  WHERE department_id = NEW.department_id
    AND cycle_id = NEW.cycle_id
    AND status IN ('approved', 'active')
    AND id <> COALESCE(NEW.id, -1);

  IF active_count >= 3 THEN
    RAISE EXCEPTION 'Máximo de três objetivos ativos por departamento e ciclo';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER objectives_active_limit
BEFORE INSERT OR UPDATE OF department_id, cycle_id, status ON objectives
FOR EACH ROW EXECUTE FUNCTION acim_limit_active_objectives();
--> statement-breakpoint
ALTER TABLE processes ADD CONSTRAINT processes_pillar_check CHECK (pillar BETWEEN 1 AND 4);
--> statement-breakpoint
ALTER TABLE daily_priorities ADD CONSTRAINT daily_priorities_position_check CHECK (position BETWEEN 1 AND 3);
--> statement-breakpoint
ALTER TABLE quarterly_reviews ADD CONSTRAINT quarterly_reviews_quarter_check CHECK (quarter BETWEEN 1 AND 4);
