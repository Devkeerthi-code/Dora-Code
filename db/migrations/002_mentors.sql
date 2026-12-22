-- Human mentors mark their own group of students instead of the AI.
alter type user_role add value if not exists 'mentor';
alter table users add column if not exists mentor_id uuid references users on delete set null;
create index if not exists users_mentor_id_idx on users(mentor_id);
