-- PostgreSQL makes new enum values available only after the migration commits.
alter type public.media_kind add value 'og';
