\set ON_ERROR_STOP on
\getenv pass PG_APP
CREATE ROLE erp_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD :'pass';
\i /migration.sql
\i /school.sql
\getenv lotus LOTUS
\getenv river RIVER
INSERT INTO "Institution" VALUES (:'lotus','Lotus School'),(:'river','River School');
