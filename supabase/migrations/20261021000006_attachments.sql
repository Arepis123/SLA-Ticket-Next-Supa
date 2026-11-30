-- Step 5: attachments.
--
-- The files live in Supabase Storage, in a private bucket: there is no public
-- URL, every download goes through the app. ticket_attachments records which
-- ticket, reply or work log each file belongs to.

-- A bucket is a row in storage.buckets. Creating it here (rather than in the
-- dashboard) means `supabase db push` sets it up on the cloud project too.
-- Storage itself rejects anything over 10 MB or of another type.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments',
  'attachments',
  false,
  10 * 1024 * 1024,
  array[
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf', 'text/plain', 'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/zip', 'video/mp4', 'video/quicktime'
  ]
);

create table public.ticket_attachments (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.tickets on delete cascade,
  -- At most one of these: neither means it was attached to the original report.
  comment_id bigint references public.ticket_comments on delete cascade,
  work_log_id bigint references public.ticket_work_logs on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete restrict,
  -- The object's name in the bucket: tickets/<ticket id>/<random>.<ext>
  path text not null unique,
  -- 1, 2, 3… per ticket, never reused (set by the trigger below).
  sequence int not null,
  -- What people see, e.g. TKT-2026-00001-1.png. The uploader's own filename is
  -- not kept: names like "Screenshot 2026-10-19 at 7.39.39 PM" leak when and
  -- on what device a file was made.
  display_name text not null,
  extension text not null check (extension ~ '^[a-z0-9]{1,5}$'),
  mime_type text not null,
  size bigint not null check (size > 0),
  created_at timestamptz not null default now(),

  unique (ticket_id, sequence),
  constraint one_parent check (comment_id is null or work_log_id is null)
);

create index ticket_attachments_ticket_idx on public.ticket_attachments (ticket_id);
create index ticket_attachments_comment_idx on public.ticket_attachments (comment_id);
create index ticket_attachments_work_log_idx on public.ticket_attachments (work_log_id);

-- How many files the ticket has ever had. A counter, not max(sequence) + 1,
-- so deleting the newest file does not hand its number to the next upload.
alter table public.tickets add column last_attachment_sequence int not null default 0;

-- Numbers each file within its ticket and builds its display name. The UPDATE
-- locks the ticket row, so two uploads at the same moment take turns and can
-- never get the same number.
create function public.number_attachment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket_reference text;
begin
  update public.tickets
  set last_attachment_sequence = last_attachment_sequence + 1
  where id = new.ticket_id
  returning reference, last_attachment_sequence into ticket_reference, new.sequence;

  new.display_name := format('%s-%s.%s', ticket_reference, new.sequence, new.extension);

  return new;
end;
$$;

create trigger ticket_attachments_number before insert on public.ticket_attachments
  for each row execute function public.number_attachment();

revoke execute on function public.number_attachment from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Who can see and add attachments
-- ---------------------------------------------------------------------------

alter table public.ticket_attachments enable row level security;

-- Visible when its ticket is, and when its reply or work log is. The
-- comments policy already hides internal notes from clients, so a file on an
-- internal note is hidden with it, with no extra rule.
create policy "See attachments you can see the parent of"
  on public.ticket_attachments for select to authenticated
  using (
    exists (select 1 from public.tickets where id = ticket_id)
    and (comment_id is null or exists (select 1 from public.ticket_comments where id = comment_id))
    and (work_log_id is null or exists (select 1 from public.ticket_work_logs where id = work_log_id))
  );

-- Only onto something you wrote yourself, on a ticket you can see.
create policy "Attach files to your own messages"
  on public.ticket_attachments for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.tickets where id = ticket_id)
    and (comment_id is null or exists (
      select 1 from public.ticket_comments c where c.id = comment_id and c.ticket_id = ticket_attachments.ticket_id and c.user_id = auth.uid()
    ))
    and (work_log_id is null or exists (
      select 1 from public.ticket_work_logs w where w.id = work_log_id and w.ticket_id = ticket_attachments.ticket_id and w.user_id = auth.uid()
    ))
    -- Files on the report itself only from its reporter.
    and (comment_id is not null or work_log_id is not null or exists (
      select 1 from public.tickets t where t.id = ticket_id and t.reporter_id = auth.uid()
    ))
  );

revoke insert, update, delete on public.ticket_attachments from authenticated;
grant insert (ticket_id, comment_id, work_log_id, path, extension, mime_type, size) on public.ticket_attachments to authenticated;

-- ---------------------------------------------------------------------------
-- The files themselves (storage.objects has RLS too)
-- ---------------------------------------------------------------------------
-- storage.foldername('tickets/12/abc.png') is {tickets,12}, so [2] is the
-- ticket id.

create policy "Upload files to tickets you can see"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = 'tickets'
    and exists (
      select 1 from public.tickets where id::text = (storage.foldername(name))[2]
    )
  );

-- Reading a file needs its ticket_attachments row to be visible, so all the
-- rules above (internal notes included) apply to downloads as well.
create policy "Download files whose attachment you can see"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'attachments'
    and exists (select 1 from public.ticket_attachments where path = name)
  );
