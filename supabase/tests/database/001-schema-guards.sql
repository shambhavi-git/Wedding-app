-- Structural guards. These fail CI when someone adds a table without RLS, a
-- policy-less table, a table without wedding_id, a grant to "anon", a security
-- definer function without a fixed search_path, or an RLS-bypassing view.

begin;
set local search_path = public, extensions;
select * from no_plan();

select is(
  (select array_agg(c.relname::text order by c.relname)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity),
  null,
  'every table in public/private has row level security enabled'
);

select is(
  (select array_agg(c.relname::text order by c.relname)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and c.relname not in ('payment_events', 'platform_admins', 'handoffs')  -- service-role only, intentionally no policies
     and not exists (select 1 from pg_policy p where p.polrelid = c.oid)),
  null,
  'every public table (except service-only payment_events, platform_admins, handoffs) has at least one policy'
);

select is(
  (select array_agg(c.relname::text order by c.relname)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and c.relname not in ('weddings', 'payment_events', 'features', 'pack_features', 'host_profiles', 'platform_admins', 'handoffs')
     and not exists (
       select 1 from pg_attribute a
       where a.attrelid = c.oid and a.attname = 'wedding_id' and a.attnotnull and not a.attisdropped)),
  null,
  'every wedding-data table has a NOT NULL wedding_id'
);

select is(
  (select array_agg(c.relname::text order by c.relname)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
     and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
       or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))),
  null,
  'anon (no session) has no privileges on any public table'
);

select is(
  (select array_agg(c.relname::text order by c.relname)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and has_table_privilege('authenticated', c.oid, 'select')
     and c.relname = 'payment_events'),
  null,
  'signed-in users cannot read payment_events'
);

select is(
  (select array_agg(p.oid::regprocedure::text order by 1)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private')
     and has_function_privilege('anon', p.oid, 'execute')),
  null,
  'anon cannot execute any of our functions'
);

select is(
  (select array_agg(p.oid::regprocedure::text order by 1)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg = 'search_path=""')),
  null,
  'every security definer function pins search_path to empty'
);

select is(
  (select array_agg(c.relname::text order by c.relname)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'v'
     and not coalesce(c.reloptions @> array['security_invoker=true'], false)),
  null,
  'no view in public bypasses RLS (security_invoker required)'
);

select is(
  (select count(*)::int from pg_namespace n
   join pg_class c on c.relnamespace = n.oid
   where n.nspname = 'private' and c.relkind in ('r', 'p', 'v', 'm')),
  0,
  'private schema holds functions only, no tables or views'
);

-- Composite foreign keys reject rows that point into another wedding.
select tests.seed();

select throws_ok(
  format($$insert into public.menus (wedding_id, function_id, meal) values (%L, %L, 'x')$$,
         tests.w('a'), tests.f('b', 'sangeet')),
  '23503', null, 'menu of wedding A cannot reference a function of wedding B');

select throws_ok(
  format($$insert into public.functions (wedding_id, name, venue_id) values (%L, 'x', %L)$$,
         tests.w('a'), tests.v('b', 'palace')),
  '23503', null, 'function of wedding A cannot use a venue of wedding B');

select throws_ok(
  format($$insert into public.membership_groups (wedding_id, user_id, group_id) values (%L, %L, %L)$$,
         tests.w('a'), tests.u('a_guest'), tests.g('b', 'family')),
  '23503', null, 'guest of wedding A cannot be put in a group of wedding B');

select throws_ok(
  format($$insert into public.function_access (wedding_id, function_id, user_id) values (%L, %L, %L)$$,
         tests.w('a'), tests.f('b', 'haldi'), tests.u('a_guest')),
  '23503', null, 'guest of wedding A cannot be granted a function of wedding B');

select throws_ok(
  format($$insert into public.function_groups (wedding_id, function_id, group_id) values (%L, %L, %L)$$,
         tests.w('a'), tests.f('a', 'haldi'), tests.g('b', 'family')),
  '23503', null, 'function of wedding A cannot be restricted to a group of wedding B');

select throws_ok(
  format($$insert into public.join_links (wedding_id, function_id, token) values (%L, %L, %L)$$,
         tests.w('a'), tests.f('b', 'haldi'), repeat('z', 40)),
  '23503', null, 'link of wedding A cannot point at a function of wedding B');

select throws_ok(
  format($$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes)
           values (%L, %L, %L, %L, '', %L, 'image/jpeg', 10)$$,
         tests.w('a'), tests.m('a', 'x'), tests.f('b', 'sangeet'), tests.u('a_guest'), tests.r2_key('a', 'x')),
  '23503', null, 'photo of wedding A cannot be filed under a function of wedding B');

select throws_ok(
  format($$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes)
           values (%L, %L, %L, %L, '', %L, 'image/jpeg', 10)$$,
         tests.w('a'), tests.m('a', 'x'), tests.f('a', 'sangeet'), tests.u('b_guest'), tests.r2_key('a', 'x')),
  '23503', null, 'a guest of wedding B cannot be the uploader of a photo in wedding A');

select throws_ok(
  format($$insert into public.media (wedding_id, id, function_id, uploader_id, uploader_name, r2_key, content_type, bytes)
           values (%L, %L, %L, %L, '', %L, 'image/jpeg', 10)$$,
         tests.w('a'), tests.m('a', 'x'), tests.f('a', 'sangeet'), tests.u('a_guest'),
         'w/' || tests.w('b') || '/m/' || tests.m('a', 'x') || '/orig.jpg'),
  '23514', null, 'a photo row cannot point at another wedding''s storage path');

select throws_ok(
  format($$insert into public.media_reports (wedding_id, media_id, reporter_id) values (%L, %L, %L)$$,
         tests.w('a'), tests.m('b', 'live'), tests.u('a_guest')),
  '23503', null, 'report in wedding A cannot reference a photo of wedding B');

select throws_ok(
  format($$insert into public.parse_jobs (wedding_id, file_key) values (%L, %L)$$,
         tests.w('a'), 'w/' || tests.w('b') || '/invites/x.pdf'),
  '23514', null, 'invite parse job cannot read another wedding''s file');

select throws_ok(
  format($$insert into public.shagun_notes (wedding_id, goal_id, giver_id, giver_name) values (%L, %L, %L, '')$$,
         tests.w('a'), tests.id('goal', 'b_home'), tests.u('a_guest')),
  '23503', null, 'shagun note in wedding A cannot point at a goal of wedding B');

select * from finish();
rollback;
