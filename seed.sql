USE smart_campus;

-- Demo academic data only. This script intentionally creates no user accounts
-- and contains no real student personal information.

INSERT INTO subjects (code, name, course, semester) VALUES
  ('CS401', 'Advanced Data Structures', 'B.Tech Computer Science', 'Semester 6'),
  ('CS402', 'Cloud Computing', 'B.Tech Computer Science', 'Semester 6'),
  ('CS403', 'Database Administration', 'B.Tech Computer Science', 'Semester 6'),
  ('CS404', 'Software Testing and Quality Assurance', 'B.Tech Computer Science', 'Semester 6'),
  ('CS405', 'Artificial Intelligence Fundamentals', 'B.Tech Computer Science', 'Semester 6'),
  ('IT401', 'Full Stack Web Development', 'B.Sc Information Technology', 'Semester 6'),
  ('IT402', 'Cybersecurity Principles', 'B.Sc Information Technology', 'Semester 6'),
  ('IT403', 'Mobile Application Development', 'B.Sc Information Technology', 'Semester 6'),
  ('MA401', 'Applied Statistics', 'B.Tech Computer Science', 'Semester 6'),
  ('EC401', 'Internet of Things Systems', 'B.Tech Electronics', 'Semester 6')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  course = VALUES(course),
  semester = VALUES(semester),
  is_active = TRUE;

INSERT INTO assignments (subject_id, title, description, due_at)
SELECT subj.id, sample.title, sample.description,
       DATE_ADD(CURRENT_DATE(), INTERVAL sample.due_days DAY) + INTERVAL 23 HOUR + INTERVAL 59 MINUTE
FROM (
  SELECT 'CS401' AS subject_code, 'Graph Algorithms Lab' AS title,
         'Implement breadth-first search, depth-first search, and shortest-path traversal on sample graphs.' AS description,
         7 AS due_days
  UNION ALL SELECT 'CS402', 'Deploy a Scalable Web Service',
         'Document a cloud deployment plan with a simple architecture diagram and an estimated resource profile.', 10
  UNION ALL SELECT 'CS403', 'Relational Database Design',
         'Design normalized tables for a campus club system and explain keys and constraints.', 12
  UNION ALL SELECT 'CS404', 'Test Plan for Student Portal',
         'Create test cases for sign-in, timetable browsing, assignment submission, and event registration.', 15
  UNION ALL SELECT 'CS405', 'Introductory Machine Learning Report',
         'Compare two supervised learning approaches and describe how you would evaluate them.', 18
  UNION ALL SELECT 'IT401', 'Campus Events Web App',
         'Build a responsive event listing with a form flow and input validation.', 20
) AS sample
JOIN subjects subj ON subj.code = sample.subject_code COLLATE utf8mb4_0900_ai_ci
WHERE NOT EXISTS (
  SELECT 1 FROM assignments existing WHERE existing.title = sample.title COLLATE utf8mb4_0900_ai_ci
);

INSERT INTO timetable_entries (subject_id, day_of_week, start_time, end_time, room, class_type)
SELECT subj.id, sample.day_of_week, sample.start_time, sample.end_time,
       sample.room, sample.class_type
FROM (
  SELECT 'CS401' AS subject_code, 1 AS day_of_week, '09:00:00' AS start_time,
         '10:00:00' AS end_time, 'A-204' AS room, 'Lecture' AS class_type
  UNION ALL SELECT 'CS402', 1, '10:15:00', '11:15:00', 'C-110', 'Lecture'
  UNION ALL SELECT 'CS403', 2, '09:00:00', '10:00:00', 'B-312', 'Lecture'
  UNION ALL SELECT 'CS404', 2, '11:15:00', '12:15:00', 'D-105', 'Lab'
  UNION ALL SELECT 'CS405', 3, '09:00:00', '10:00:00', 'A-108', 'Lecture'
  UNION ALL SELECT 'IT401', 3, '11:15:00', '12:15:00', 'C-204', 'Lab'
  UNION ALL SELECT 'IT402', 4, '09:00:00', '10:00:00', 'B-210', 'Lecture'
  UNION ALL SELECT 'IT403', 4, '13:15:00', '14:15:00', 'D-112', 'Lab'
  UNION ALL SELECT 'MA401', 5, '09:00:00', '10:00:00', 'A-206', 'Lecture'
  UNION ALL SELECT 'EC401', 5, '11:15:00', '12:15:00', 'E-101', 'Lab'
) AS sample
JOIN subjects subj ON subj.code = sample.subject_code COLLATE utf8mb4_0900_ai_ci
WHERE NOT EXISTS (
  SELECT 1 FROM timetable_entries existing
  WHERE existing.subject_id = subj.id
    AND existing.day_of_week = sample.day_of_week
    AND existing.start_time = sample.start_time
);

INSERT INTO campus_events (title, description, event_type, starts_at, location)
SELECT sample.title, sample.description, sample.event_type,
       DATE_ADD(CURRENT_DATE(), INTERVAL sample.days_from_now DAY) + INTERVAL sample.start_hour HOUR,
       sample.location
FROM (
  SELECT 'AI and Innovation Week' AS title,
         'Student demos, short talks, and guided sessions on responsible AI and campus technology.' AS description,
         'Technology' AS event_type, 5 AS days_from_now, 10 AS start_hour,
         'Innovation Auditorium' AS location
  UNION ALL SELECT 'Campus Project Expo',
         'Showcase course projects and meet student teams from across departments.',
         'Academic', 12, 10, 'Central Quadrangle'
  UNION ALL SELECT 'Career Readiness Workshop',
         'Practice interview introductions and review portfolio basics with alumni mentors.',
         'Career', 19, 14, 'Seminar Hall B'
  UNION ALL SELECT 'Campus Culture Night',
         'An evening of music, performances, and food hosted by student clubs.',
         'Campus life', 26, 18, 'Central Quadrangle'
) AS sample
WHERE NOT EXISTS (
  SELECT 1 FROM campus_events existing WHERE existing.title = sample.title COLLATE utf8mb4_0900_ai_ci
);

INSERT INTO announcements (title, body, category, published_at)
SELECT sample.title, sample.body, sample.category, CURRENT_TIMESTAMP()
FROM (
  SELECT 'Semester project registration is open' AS title,
         'Choose your project group and submit a topic through the department office before the registration window closes.' AS body,
         'Academic' AS category
  UNION ALL SELECT 'Computer labs: updated access hours',
         'Computer labs are open from 8:00 AM to 7:00 PM on weekdays. Please carry your campus ID.',
         'Campus'
  UNION ALL SELECT 'Coding club meetup this Friday',
         'Join the coding club for a peer-led problem-solving session. Beginners are welcome.',
         'Student clubs'
  UNION ALL SELECT 'Campus shuttle pickup point',
         'The afternoon shuttle now boards beside the east gate. Check the notice board for the route schedule.',
         'Transport'
) AS sample
WHERE NOT EXISTS (
  SELECT 1 FROM announcements existing WHERE existing.title = sample.title COLLATE utf8mb4_0900_ai_ci
);
