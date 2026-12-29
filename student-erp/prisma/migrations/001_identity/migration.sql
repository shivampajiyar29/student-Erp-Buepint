BEGIN;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN','OFFICE_ADMIN','TEACHER','ACCOUNTANT','STUDENT','PARENT');
CREATE TABLE "Institution"(institution_id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE "Account"(
 institution_id uuid REFERENCES "Institution" NOT NULL, id uuid NOT NULL,
 login text NOT NULL, password text, role "Role" NOT NULL, active boolean NOT NULL DEFAULT true,
 version int NOT NULL DEFAULT 1, factor text, counter bigint NOT NULL DEFAULT -1, handle text NOT NULL,
 PRIMARY KEY(institution_id,id), UNIQUE(institution_id,login));
CREATE TABLE "Grant"(
 institution_id uuid NOT NULL,digest text NOT NULL,uid uuid NOT NULL,kind text NOT NULL CHECK(kind IN ('activate','recovery')),expires timestamp(3) NOT NULL,
 PRIMARY KEY(institution_id,digest), UNIQUE(institution_id,uid),
 FOREIGN KEY(institution_id,uid) REFERENCES "Account");
CREATE TABLE "Session"(
 institution_id uuid NOT NULL,digest text NOT NULL,uid uuid NOT NULL,version int NOT NULL,mfa boolean NOT NULL,
 expires timestamp(3) NOT NULL,idle timestamp(3) NOT NULL,
 PRIMARY KEY(institution_id,digest),FOREIGN KEY(institution_id,uid) REFERENCES "Account");
CREATE INDEX session_by_user ON "Session"(institution_id,uid);
CREATE TABLE "Audit"(
 institution_id uuid REFERENCES "Institution" NOT NULL,id uuid NOT NULL,at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 actor text NOT NULL,action text NOT NULL,target text,result text NOT NULL,
 PRIMARY KEY(institution_id,id));
CREATE INDEX audit_time ON "Audit"(institution_id,at);
CREATE TABLE "Privacy"(
 institution_id uuid NOT NULL,id uuid NOT NULL,uid uuid NOT NULL,agent uuid NOT NULL,
 kind text NOT NULL,detail text NOT NULL,state text NOT NULL DEFAULT 'OPEN',created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(uid<>agent),PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,uid) REFERENCES "Account",FOREIGN KEY(institution_id,agent) REFERENCES "Account");
CREATE INDEX privacy_owner ON "Privacy"(institution_id,uid);
CREATE INDEX privacy_agent ON "Privacy"(institution_id,agent);
GRANT USAGE ON SCHEMA public TO erp_app;
GRANT SELECT ON "Institution" TO erp_app;
GRANT SELECT, INSERT ON "Audit" TO erp_app;
GRANT SELECT, INSERT, UPDATE ON "Account","Privacy" TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Session","Grant" TO erp_app;
ALTER TABLE "Account" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Account" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Account" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid);
ALTER TABLE "Grant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Grant" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Grant" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid);
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Session" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Session" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid);
ALTER TABLE "Privacy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Privacy" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Privacy" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid);
ALTER TABLE "Audit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Audit" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Audit" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid);
ALTER TABLE "Institution" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Institution" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Institution" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id', true),'')::uuid);
COMMIT;
