BEGIN;
CREATE TABLE "SchoolYear" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 "label" text NOT NULL,
 "start" text NOT NULL,
 "end" text NOT NULL,
 "periods" integer NOT NULL,
 "feeGate" boolean NOT NULL,
 "holidays" text NOT NULL,
 "weekends" text NOT NULL,
 "correctionDays" integer NOT NULL,
 UNIQUE(institution_id,"label")
);
ALTER TABLE "SchoolYear" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SchoolYear" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "SchoolYear" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT ON "SchoolYear" TO erp_app;
CREATE TABLE "Section" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"year") REFERENCES "SchoolYear"(institution_id,id),
 "year" uuid NOT NULL,
 "grade" text NOT NULL,
 "name" text NOT NULL,
 "capacity" integer NOT NULL,
 UNIQUE(institution_id,"year","grade","name")
);
ALTER TABLE "Section" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Section" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Section" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT ON "Section" TO erp_app;
CREATE TABLE "Subject" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 "code" text NOT NULL,
 "title" text NOT NULL,
 UNIQUE(institution_id,"code")
);
ALTER TABLE "Subject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Subject" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Subject" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT ON "Subject" TO erp_app;
CREATE TABLE "Assignment" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"teacher") REFERENCES "Account"(institution_id,id),
 "teacher" uuid NOT NULL,
 FOREIGN KEY(institution_id,"section") REFERENCES "Section"(institution_id,id),
 "section" uuid NOT NULL,
 FOREIGN KEY(institution_id,"subject") REFERENCES "Subject"(institution_id,id),
 "subject" uuid,
 "start" text NOT NULL,
 "end" text NOT NULL,
 "revoked" boolean NOT NULL
);
ALTER TABLE "Assignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Assignment" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Assignment" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT, UPDATE ON "Assignment" TO erp_app;
CREATE TABLE "Application" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"parent") REFERENCES "Account"(institution_id,id),
 "parent" uuid NOT NULL,
 FOREIGN KEY(institution_id,"year") REFERENCES "SchoolYear"(institution_id,id),
 "year" uuid NOT NULL,
 "status" text NOT NULL,
 "version" integer NOT NULL,
 "proof" text,
 FOREIGN KEY(institution_id,"verifier") REFERENCES "Account"(institution_id,id),
 "verifier" uuid,
 "profile" text,
 "granted" boolean NOT NULL,
 FOREIGN KEY(institution_id,"section") REFERENCES "Section"(institution_id,id),
 "section" uuid,
 "reason" text
);
ALTER TABLE "Application" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Application" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Application" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT, UPDATE ON "Application" TO erp_app;
CREATE TABLE "Consent" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"application") REFERENCES "Application"(institution_id,id),
 "application" uuid NOT NULL,
 FOREIGN KEY(institution_id,"parent") REFERENCES "Account"(institution_id,id),
 "parent" uuid NOT NULL,
 "proof" text NOT NULL,
 "purpose" text NOT NULL,
 "notice" text NOT NULL,
 "language" text NOT NULL,
 "decision" text NOT NULL
);
ALTER TABLE "Consent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Consent" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Consent" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT ON "Consent" TO erp_app;
CREATE TABLE "Evidence" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"application") REFERENCES "Application"(institution_id,id),
 "application" uuid NOT NULL,
 FOREIGN KEY(institution_id,"uploader") REFERENCES "Account"(institution_id,id),
 "uploader" uuid NOT NULL,
 "objectKey" text NOT NULL,
 "mime" text NOT NULL,
 "size" integer NOT NULL,
 "checksum" text NOT NULL,
 UNIQUE(institution_id,"objectKey")
);
ALTER TABLE "Evidence" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Evidence" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Evidence" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT ON "Evidence" TO erp_app;
CREATE TABLE "Student" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"application") REFERENCES "Application"(institution_id,id),
 "application" uuid NOT NULL,
 "admission" text NOT NULL,
 FOREIGN KEY(institution_id,"account") REFERENCES "Account"(institution_id,id),
 "account" uuid NOT NULL,
 "profile" text NOT NULL,
 "version" integer NOT NULL,
 "held" boolean NOT NULL,
 UNIQUE(institution_id,"application"),
 UNIQUE(institution_id,"admission"),
 UNIQUE(institution_id,"account")
);
ALTER TABLE "Student" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Student" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Student" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT, UPDATE ON "Student" TO erp_app;
CREATE TABLE "Guardian" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"student") REFERENCES "Student"(institution_id,id),
 "student" uuid NOT NULL,
 FOREIGN KEY(institution_id,"parent") REFERENCES "Account"(institution_id,id),
 "parent" uuid NOT NULL,
 FOREIGN KEY(institution_id,"verifier") REFERENCES "Account"(institution_id,id),
 "verifier" uuid NOT NULL,
 "proof" text NOT NULL,
 "active" boolean NOT NULL,
 UNIQUE(institution_id,"student","parent")
);
ALTER TABLE "Guardian" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Guardian" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Guardian" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT, UPDATE ON "Guardian" TO erp_app;
CREATE TABLE "Placement" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"student") REFERENCES "Student"(institution_id,id),
 "student" uuid NOT NULL,
 FOREIGN KEY(institution_id,"section") REFERENCES "Section"(institution_id,id),
 "section" uuid NOT NULL,
 "roll" text NOT NULL,
 "start" text NOT NULL,
 "end" text NOT NULL
);
ALTER TABLE "Placement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Placement" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Placement" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT, UPDATE ON "Placement" TO erp_app;
CREATE TABLE "Attendance" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"placement") REFERENCES "Placement"(institution_id,id),
 "placement" uuid NOT NULL,
 "day" text NOT NULL,
 "slot" integer NOT NULL,
 "status" text NOT NULL,
 FOREIGN KEY(institution_id,"actor") REFERENCES "Account"(institution_id,id),
 "actor" uuid NOT NULL,
 "version" integer NOT NULL,
 UNIQUE(institution_id,"placement","day","slot")
);
ALTER TABLE "Attendance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Attendance" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Attendance" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT, UPDATE ON "Attendance" TO erp_app;
CREATE TABLE "Correction" (
 institution_id uuid NOT NULL REFERENCES "Institution",
 id uuid NOT NULL,
 created timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(institution_id,id),
 FOREIGN KEY(institution_id,"attendance") REFERENCES "Attendance"(institution_id,id),
 "attendance" uuid NOT NULL,
 FOREIGN KEY(institution_id,"actor") REFERENCES "Account"(institution_id,id),
 "actor" uuid NOT NULL,
 "prior" text NOT NULL,
 "revised" text NOT NULL,
 "reason" text NOT NULL
);
ALTER TABLE "Correction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Correction" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON "Correction" TO erp_app
 USING (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid)
 WITH CHECK (institution_id = nullif(current_setting('app.institution_id',true),'')::uuid);
GRANT SELECT, INSERT ON "Correction" TO erp_app;

ALTER TABLE "SchoolYear" ADD CHECK (start < "end" AND periods BETWEEN 1 AND 12);
ALTER TABLE "Section" ADD CHECK(capacity > 0);
ALTER TABLE "Placement" ADD CHECK(start <= "end");
CREATE INDEX attendance_day ON "Attendance"(institution_id,day,slot);
CREATE INDEX applications_owner ON "Application"(institution_id,parent);
CREATE INDEX by_teacher ON "Assignment"(institution_id,teacher,section);
CREATE INDEX by_parent ON "Guardian"(institution_id,parent,active);
CREATE INDEX placement_section ON "Placement"(institution_id,section,start,"end");
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Placement" ADD EXCLUDE USING gist (institution_id WITH =, student WITH =, (int4range(replace(start,'-','')::int,replace("end",'-','')::int,'[]')) WITH &&);
ALTER TABLE "Placement" ADD EXCLUDE USING gist (institution_id WITH =, section WITH =, roll WITH =, (int4range(replace(start,'-','')::int,replace("end",'-','')::int,'[]')) WITH &&);

COMMIT;