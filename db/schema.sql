-- Схема БД підсистеми вибору вибіркових дисциплін (еталонна реалізація v1.0).
CREATE TABLE app_user (id int PRIMARY KEY, login text UNIQUE NOT NULL, full_name text NOT NULL, role text NOT NULL, email text NOT NULL);
CREATE TABLE educational_program (id serial PRIMARY KEY, title text NOT NULL, credit_norm numeric(4,1) NOT NULL);
CREATE TABLE student (id int PRIMARY KEY REFERENCES app_user, program_id int NOT NULL REFERENCES educational_program,
  year int NOT NULL, average_grade numeric(5,2) NOT NULL);
CREATE TABLE teacher (id int PRIMARY KEY REFERENCES app_user, position text NOT NULL);
CREATE TABLE discipline_catalog (id serial PRIMARY KEY, program_id int NOT NULL REFERENCES educational_program,
  academic_year text NOT NULL, status text NOT NULL DEFAULT 'draft');
CREATE TABLE selection_period (catalog_id int PRIMARY KEY REFERENCES discipline_catalog ON DELETE CASCADE,
  start_date timestamptz NOT NULL, end_date timestamptz NOT NULL);
CREATE TABLE mandatory_discipline (id serial PRIMARY KEY, program_id int NOT NULL REFERENCES educational_program, year int NOT NULL,
  title text NOT NULL, ects_credits numeric(3,1) NOT NULL, semester int NOT NULL);
CREATE TABLE elective_discipline (id int PRIMARY KEY DEFAULT nextval('mandatory_discipline_id_seq'),
  catalog_id int NOT NULL REFERENCES discipline_catalog ON DELETE CASCADE, title text NOT NULL, ects_credits numeric(3,1) NOT NULL,
  semester int NOT NULL, description text NOT NULL DEFAULT '', min_students int NOT NULL, max_students int NOT NULL,
  year int NOT NULL, status text NOT NULL DEFAULT 'offered', teacher_id int NOT NULL REFERENCES teacher);
CREATE TABLE elective_program (elective_id int REFERENCES elective_discipline ON DELETE CASCADE,
  program_id int REFERENCES educational_program, PRIMARY KEY (elective_id, program_id));
CREATE TABLE study_group (id serial PRIMARY KEY, elective_id int NOT NULL REFERENCES elective_discipline ON DELETE CASCADE, number text NOT NULL);
CREATE TABLE enrollment (id serial PRIMARY KEY, student_id int NOT NULL REFERENCES student, elective_id int NOT NULL REFERENCES elective_discipline,
  status text NOT NULL, enrolled_at timestamptz NOT NULL, group_id int REFERENCES study_group);
CREATE TABLE individual_study_plan (id serial PRIMARY KEY, student_id int NOT NULL REFERENCES student, academic_year text NOT NULL,
  status text NOT NULL, signed_at timestamptz, approved_at timestamptz);
CREATE TABLE plan_discipline (plan_id int REFERENCES individual_study_plan ON DELETE CASCADE, discipline_id int NOT NULL,
  PRIMARY KEY (plan_id, discipline_id));
CREATE TABLE notification (id serial PRIMARY KEY, student_id int NOT NULL REFERENCES student, type text NOT NULL, text text NOT NULL,
  sent_at timestamptz NOT NULL);
CREATE TABLE audit_record (id serial PRIMARY KEY, user_id int NOT NULL REFERENCES app_user, time timestamptz NOT NULL,
  action text NOT NULL, entity text NOT NULL);
CREATE INDEX ON enrollment (student_id);
CREATE INDEX ON enrollment (elective_id);
CREATE INDEX ON notification (student_id, type, sent_at);
