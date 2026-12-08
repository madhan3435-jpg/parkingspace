-- Enforce support-ticket input bounds at the database boundary as well as in the UI.
ALTER TABLE public.support_tickets
  ADD CONSTRAINT support_tickets_subject_length_check
    CHECK (length(btrim(subject)) BETWEEN 1 AND 200),
  ADD CONSTRAINT support_tickets_description_length_check
    CHECK (length(btrim(description)) BETWEEN 1 AND 5000),
  ADD CONSTRAINT support_tickets_status_check
    CHECK (status IS NULL OR status IN ('open', 'in_progress', 'resolved', 'closed'));
