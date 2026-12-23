-- Notes the helper writes while working with a student; the student sees them on their help card.
alter table help_tickets add column if not exists notes text not null default '';
