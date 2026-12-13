-- Rate limiting for the public /mcp endpoint. Fixed one-minute windows, counted in one atomic upsert per key.
-- Only the server (service role) can call it; nobody can read or write the table directly.
create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits integer not null
);
alter table public.rate_limits enable row level security;

-- Counts one hit against each key and returns 0 if all are within their limit,
-- otherwise the number of seconds until the window resets.
create function public.hit_rate_limits(_keys text[], _limits integer[], _seconds integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  i integer;
  n integer;
  retry integer := 0;
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / _seconds) * _seconds);
begin
  for i in 1 .. coalesce(array_length(_keys, 1), 0) loop
    insert into public.rate_limits as t (key, window_start, hits)
    values (_keys[i], w, 1)
    on conflict (key) do update
      set hits = case when t.window_start = w then t.hits + 1 else 1 end,
          window_start = w
    returning t.hits into n;
    if n > _limits[i] then
      retry := greatest(retry, ceil(extract(epoch from (w + make_interval(secs => _seconds) - now())))::integer);
    end if;
  end loop;
  -- Tidy up old keys now and then.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 hour';
  end if;
  return retry;
end;
$$;
revoke all on function public.hit_rate_limits(text[], integer[], integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limits(text[], integer[], integer) to service_role;
