const express = require('express');
const { requireAuth, publicUser } = require('./auth');
const { loadAttendance } = require('./attendance');
const { loadAssignments } = require('./assignments');
const { loadEvents } = require('./events');
const { loadTimetable } = require('./timetable');
const { loadAnnouncements } = require('./announcements');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const user = publicUser(req.user);
  // Let the client redirect admins and handle accounts without a student profile.
  if (user.role !== 'student' || !user.student) {
    return res.json({ data: { user, overview: null } });
  }
  const [announcements, attendance, assignments, events, timetable] = await Promise.all([
    loadAnnouncements(req.user),
    loadAttendance(req.user),
    loadAssignments(req.user),
    loadEvents(req.user),
    loadTimetable(req.user),
  ]);
  res.json({ data: { user, overview: { announcements, attendance, assignments, events, timetable } } });
});

module.exports = router;
