create schema private;
create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create role anon;
create role authenticated;
create role service_role;
create table auth.users (id uuid primary key default gen_random_uuid(),email text,email_confirmed_at timestamptz,deleted_at timestamptz);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.admin_users(user_id uuid primary key,role text);
CREATE OR REPLACE FUNCTION public.is_legacy_link_admin(p_user_id uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists(select 1 from public.admin_users where user_id=p_user_id and role in ('super_admin','admin','fulfillment')); $function$
;
insert into auth.users(email,email_confirmed_at) values ('owner@example.invalid',now()),('guest@example.invalid',now());
insert into public.admin_users select id,'super_admin' from auth.users where email='owner@example.invalid';
create table public.people(id uuid primary key,created_by_user_id uuid,linked_user_id uuid,first_name text,last_name text,display_name text,is_living boolean,death_date date,merged_into_person_id uuid);
create table public.family_relationships(created_by_user_id uuid,person_id uuid,related_person_id uuid,relationship_type text);


