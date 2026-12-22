-- Gives every active student without an active mentor to the active mentor with the fewest students.
-- Students are taken in course order, so each group gets a mix. Existing groups never change. Returns how many moved.
create or replace function assign_mentors() returns int language plpgsql as $$
declare s record; m uuid; moved int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('assign_mentors')); -- two runs at once can't unbalance the groups
  for s in select st.id from users st left join users me on me.id = st.mentor_id
      where st.role = 'student' and st.active and (me.id is null or me.role <> 'mentor' or not me.active)
      order by st.course, st.semester, st.name, st.email loop
    select u.id into m from users u where u.role = 'mentor' and u.active
      order by (select count(*) from users x where x.mentor_id = u.id and x.role = 'student' and x.active), u.name, u.email limit 1;
    exit when m is null;
    update users set mentor_id = m where id = s.id;
    moved := moved + 1;
  end loop;
  return moved;
end $$;
revoke execute on function assign_mentors() from public;
