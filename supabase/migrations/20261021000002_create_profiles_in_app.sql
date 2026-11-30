-- The first migration created each profile from a trigger on auth.users,
-- reading role and company from app_metadata. That works for rows inserted
-- in one go (the seed), but Supabase's admin API (auth.admin.createUser)
-- inserts the user first and writes app_metadata in a second step, so the
-- trigger saw no company and the clients_belong_to_a_company check failed.
--
-- The app now creates the profile itself, right after creating the login
-- (src/app/(app)/admin/users/actions.ts), like User::create() in Laravel.

drop trigger on_auth_user_created on auth.users;
drop function public.handle_new_user();
