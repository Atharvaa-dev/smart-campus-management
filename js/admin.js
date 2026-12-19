// Loaded only for the admin portal. All records come from authenticated routes.
window.createAdminPortal = function createAdminPortal({
  request, escapeHtml, formatDate, navIcon, content, emptyState, timetableMarkup, showDialog, showMessage,
}) {
  const esc = escapeHtml;
  let directory = [];
  let visibleStudents = [];
  let submissions = [];
  let searchTimer;
  let searchVersion = 0;
  let generation = 0;

  function createButton(type, label, secondary = false) {
    return `<button class="btn ${secondary ? 'btn-secondary' : 'btn-primary'}" type="button" data-action="admin-create" data-kind="${type}">
      <span class="plus" aria-hidden="true">+</span>${label}</button>`;
  }

  function heading(title, copy, action = '') {
    return `<div class="admin-heading"><div><h1>${title}</h1><p>${copy}</p></div>${action}</div>`;
  }

  function metric(href, icon, label, count, tone) {
    return `<a href="/admin/${href}" class="metric card ${tone}">
      <span class="metric-icon">${navIcon(icon)}</span><span class="metric-arrow" aria-hidden="true">↗</span>
      <strong>${esc(count)}</strong><span>${label}</span></a>`;
  }

  function calendar(iso) {
    return `<time class="admin-date" datetime="${esc(iso)}">${formatDate(iso, {month:'short'})}<b>${formatDate(iso, {day:'numeric'})}</b></time>`;
  }

  function eventsList(rows, full = false) {
    return rows.map(item => `<article class="admin-row">
      ${calendar(item.startsAt)}
      <div><h3>${esc(item.title)}</h3>
        <small>${formatDate(item.startsAt, {hour:'numeric', minute:'2-digit'})} · ${esc(item.location)}</small>
        ${full ? `<p>${esc(item.description)}</p>` : ''}
      </div><span class="badge">${esc(item.eventType)}</span></article>`).join('') || emptyState('No upcoming campus events.');
  }

  function newsList(rows, full = false) {
    return rows.map(item => `<article class="admin-row">
      <span class="news-icon">${navIcon('announcements')}</span><div>
        <h3>${esc(item.title)}</h3><small>${esc(item.category)} · ${formatDate(item.publishedAt)}</small>
        ${full ? `<p>${esc(item.body)}</p>` : ''}
      </div></article>`).join('') || emptyState('No announcements yet.');
  }

  function panel(title, href, body) {
    return `<section class="card admin-panel"><div class="card-head"><h2>${title}</h2>
      <a class="link-button" href="/admin/${href}">View all ↗</a></div>${body}</section>`;
  }

  function overview(data) {
    return `<section class="admin-banner">
      <div class="admin-intro">
        <span class="admin-today">${navIcon('timetable')}${formatDate(new Date(), {weekday:'long', month:'long', day:'numeric'})}</span>
        <h1>Campus <em>overview</em></h1>
        <div class="admin-actions">${createButton('assignment','New assignment')}${createButton('announcement','Post notice',true)}</div>
      </div>
      <div class="admin-landscape" aria-hidden="true">
        <svg viewBox="0 0 500 220" fill="none">
          <g class="admin-day"><circle cx="395" cy="95" r="77" fill="#ffbe37" opacity=".2"/><circle cx="395" cy="95" r="57" fill="#ffc03e"/>
            <path d="M290 68q6-1 11 6 3-9 12-10m-43 21q6-1 10 5 4-7 10-9" stroke="#382d47" stroke-width="2" stroke-linecap="round"/></g>
          <g class="admin-night" fill="#fff0bb"><path d="M400 23A48 48 0 1 0 441 85 39 39 0 0 1 400 23Z"/>
            <path d="M425 37l3 9 8 3-8 2-3 10-3-10-8-2 8-3zM310 47l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>
            <circle cx="347" cy="22" r="2"/><circle cx="472" cy="58" r="2"/><circle cx="166" cy="20" r="2"/></g>
          <g class="paper-flight" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8">
            <path d="M-55 82C28 14 43 124 89 89s-30-32-7-6q18 22 70-34" stroke-dasharray="4 5"/>
            <path d="M128 42l48-18-20 44-7-16z" fill="#fffdf8" stroke="#332445"/>
            <path d="M149 52l27-28-34 24-1 10z" fill="#ad8be4" stroke="#332445"/>
          </g>
        </svg>
      </div></section>
      <div class="admin-metrics">
        ${metric('students','students','Active students',data.studentCount,'lavender')}
        ${metric('timetable','assignments','Active subjects',data.subjectCount,'mint')}
        ${metric('assignments','work','Assignments',data.assignmentCount,'peach')}
        ${metric('events','timetable','Upcoming events',data.eventCount,'gold')}
      </div>
      <div class="admin-panels">
        ${panel('Upcoming events','events',eventsList(data.upcomingEvents.slice(0,4)))}
        ${panel('Latest announcements','announcements',newsList(data.notices))}
      </div>`;
  }

  function table(columns, body, id) {
    return `<div class="table-wrap"><table class="data-table"><thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody id="${id}">${body}</tbody></table></div>`;
  }

  function search(id, text) {
    return `<label class="admin-search">${navIcon('search')}<input id="${id}" class="input" type="search" maxlength="100" aria-label="${text}" placeholder="${id === 'work-search' ? 'Search submissions' : 'Search students'}"></label>`;
  }

  function students(rows) {
    directory = rows;
    visibleStudents = rows;
    return heading('Students','View student records and update attendance.',createButton('attendance','Record attendance')) +
      `<section class="card admin-table"><div class="admin-tools">${search('admin-student-search','Search by name, ID, course or email')}</div>
        ${table(['Student','Course','Attendance'],studentRows(rows),'admin-students')}</section>`;
  }

  function work(rows) {
    submissions = rows;
    return heading('Assignments','Review responses and update submission status.',createButton('assignment','New assignment')) +
      `<section class="card admin-table"><div class="admin-tools">
        ${search('work-search','Search assignments, subjects or students')}
        <select id="work-status" aria-label="Filter submissions by status">
          <option value="">All statuses</option><option value="pending">Pending</option>
          <option value="in_progress">In progress</option><option value="submitted">Submitted</option>
        </select></div>
        ${table(['Assignment','Student','Due','Response','Status','Action'],submissionRows(rows),'submission-list')}</section>`;
  }

  const views = {
    overview: ['/admin/overview', overview],
    students: ['/admin/students', students],
    assignments: ['/admin/assignment-submissions', work],
    timetable: ['/timetable', rows => heading('Timetable','Weekly classes by day and time.',createButton('timetable','Add class')) +
      `<section class="card admin-panel">${timetableMarkup(rows)}</section>`],
    events: ['/events', rows => heading('Campus events','Published events are visible to all students.',createButton('event','New event')) +
      `<section class="card admin-panel">${eventsList(rows,true)}</section>`],
    announcements: ['/announcements', rows => heading('Announcements','Published notices are visible to all students.',createButton('announcement','Post notice')) +
      `<section class="card admin-panel">${newsList(rows,true)}</section>`],
    activity: ['/admin/audit-log', rows => heading('Admin activity','The last 100 successful changes made by administrators.') +
      `<section class="card admin-table">${table(['When','Administrator','Action','Resource','Result'],auditRows(rows),'admin-activity')}</section>`],
  };

  async function load(view) {
    const version = ++generation;
    ++searchVersion;
    clearTimeout(searchTimer);
    const [path, render] = views[view];
    const data = await request(path);
    if (generation === version) content().innerHTML = render(data);
  }

  function filter(input) {
    if (input.id === 'admin-student-search') {
      const version = ++searchVersion;
      clearTimeout(searchTimer);
      const rows = document.querySelector('#admin-students');
      const term = input.value.trim().toLowerCase();
      const matches = directory.filter(row => [row.name,row.email,row.studentNumber,row.course,row.semester]
        .some(value => value.toLowerCase().includes(term)));
      visibleStudents = matches;
      rows.innerHTML = studentRows(matches);
      if (directory.length >= 100) {
        searchTimer = setTimeout(async () => {
          try {
            const result = await request('/admin/students?search=' + encodeURIComponent(term));
            if (version === searchVersion) {
              visibleStudents = result;
              rows.innerHTML = studentRows(result);
            }
          } catch (error) { if (version === searchVersion) showMessage(error.message); }
        }, 220);
      }
    }
    if (input.id === 'work-search' || input.id === 'work-status') {
      const term = document.querySelector('#work-search').value.trim().toLowerCase();
      const state = document.querySelector('#work-status').value;
      const rows = submissions.filter(row => (!state || row.status === state) &&
        [row.assignmentTitle,row.subjectCode,row.subjectName,row.studentNumber,row.studentName].some(v=>v.toLowerCase().includes(term)));
      document.querySelector('#submission-list').innerHTML = submissionRows(rows);
    }
  }

  function submissionRows(submissions) {
    if (!submissions.length) return '<tr><td colspan="6">No assignment submissions to review.</td></tr>';
    return submissions.map((submission) => `
      <tr data-submission-row>
        <td data-label="Assignment"><b>${escapeHtml(submission.assignmentTitle)}</b><br><span class="muted">${escapeHtml(submission.subjectCode)} · ${escapeHtml(submission.subjectName)}</span></td>
        <td data-label="Student"><b>${escapeHtml(submission.studentName)}</b><br><span class="muted">${escapeHtml(submission.studentNumber)}</span></td>
        <td data-label="Due">${formatDate(submission.dueAt)}</td>
        <td data-label="Response">${submission.submissionText ? `<details><summary>View response</summary><p>${escapeHtml(submission.submissionText)}</p></details>` : '<span class="muted">No response yet</span>'}</td>
        <td data-label="Status"><select aria-label="Status for ${escapeHtml(submission.assignmentTitle)} - ${escapeHtml(submission.studentName)}">
          <option value="pending"${submission.status === 'pending' ? ' selected' : ''}>Pending</option>
          <option value="in_progress"${submission.status === 'in_progress' ? ' selected' : ''}>In progress</option>
          <option value="submitted"${submission.status === 'submitted' ? ' selected' : ''}>Submitted</option>
        </select></td>
        <td><button class="btn btn-secondary" type="button" data-action="assignment-status-save" data-assignment-id="${escapeHtml(submission.assignmentId)}" data-student-number="${escapeHtml(submission.studentNumber)}">Save status</button></td>
      </tr>`).join('');
  }

  function auditRows(entries) {
    if (!entries.length) return '<tr><td colspan="5">No administrator changes recorded yet.</td></tr>';
    return entries.map((entry) => `<tr><td data-label="When">${formatDate(entry.createdAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td><td data-label="Administrator">${escapeHtml(entry.actorEmail || 'Deleted account')}</td><td data-label="Action">${escapeHtml(entry.action)}</td><td data-label="Resource">${escapeHtml(entry.resource)}</td><td data-label="Result">${escapeHtml(entry.statusCode)}</td></tr>`).join('');
  }

  function studentRows(students) {
    if (!students.length) return '<tr><td colspan="3">No students found.</td></tr>';
    return students.map((student) => `<tr><td data-label="Student"><b>${escapeHtml(student.name)}</b><br><span class="muted">${escapeHtml(student.studentNumber)} · ${escapeHtml(student.email)}</span></td><td data-label="Course">${escapeHtml(student.course)}<br><span class="muted">${escapeHtml(student.semester)}</span></td><td data-label="Attendance"><span class="badge">${escapeHtml(student.attendancePercent)}%</span> <small class="muted">${esc(student.attendedClasses)} / ${esc(student.totalClasses)}</small></td></tr>`).join('');
  }


  const forms = {
    announcement: ['Post notice', 'All students will see this announcement.', [
      ['title','Title','text',3], ['category','Category','text',2,'Academic'], ['body','Message','textarea'],
    ]],
    event: ['Create campus event','All students will see this event.', [
      ['title','Title','text',3], ['eventType','Event type','text',2,'Campus'], ['description','Description','textarea'],
      ['startsAt','Starts at','datetime-local'], ['location','Location','text',2],
    ]],
    assignment: ['Create assignment','Only students in the selected course and semester will see this work.', [
      ['subjectCode','Subject','subject'], ['title','Title','text',3], ['description','Description','textarea'], ['dueAt','Due at','datetime-local'],
    ]],
    timetable: ['Add class','Schedule a weekly class for the selected subject.', [
      ['subjectCode','Subject','subject'], ['dayOfWeek','Weekday','day'], ['startTime','Start time','time'],
      ['endTime','End time','time'], ['room','Room','text'], ['classType','Class type','text',1,'Lecture'],
    ]],
    attendance: ['Record attendance','Choose a student to see their subjects.', [
      ['studentNumber','Student','student'], ['subjectCode','Subject','subject'], ['classDate','Date','date'],
      ['attended','Present','checkbox'],
    ]],
  };

  function subjectOptions(subjects) {
    return subjects.map(s => `<option value="${esc(s.code)}">${esc(s.code)} · ${esc(s.name)} (${esc(s.course)} / ${esc(s.semester)})</option>`).join('');
  }

  function formField([key,label,kind,min=1,value=''],options) {
    const common = `id="admin-${key}" name="${key}" required`;
    let control;
    if (options[kind] != null) control = `<select ${common}><option value="">Select ${label.toLowerCase()}</option>${options[kind]}</select>`;
    else if (kind === 'textarea') control = `<textarea rows="3" ${common}></textarea>`;
    else if (kind === 'checkbox') return `<label class="setting-row">${label}<input class="switch" name="${key}" type="checkbox" checked></label>`;
    else control = `<input class="input" ${common} type="${kind}" minlength="${min}" value="${value}">`;
    return `<div class="field"><label for="admin-${key}">${label}</label>${control}</div>`;
  }

  async function open(type) {
    const [title,description,fields] = forms[type];
    const dialog = showDialog(title,description);
    const form = dialog.querySelector('form');
    const needsSubjects = fields.some(field => field[2] === 'subject');
    if (needsSubjects) form.innerHTML = '<p role="status">Loading subjects…</p>';
    try {
      const subjects = needsSubjects ? await request('/admin/subjects') : [];
      if (!dialog.open) return;
      const options = {
        day: ['Monday','Tuesday','Wednesday','Thursday','Friday'].map((name,i)=>`<option value="${i+1}">${name}</option>`).join(''),
        student: visibleStudents.map(s=>`<option value="${esc(s.studentNumber)}">${esc(s.name)} · ${esc(s.studentNumber)}</option>`).join(''),
        subject: type === 'attendance' ? '' : subjectOptions(subjects),
      };
      form.dataset.form = type;
      form.innerHTML = fields.map(field=>formField(field,options)).join('') +
        `<p class="app-message error" role="alert" hidden></p><button class="btn btn-primary" type="submit">${title}</button>`;
      if (type === 'attendance') {
        const student = form.elements.namedItem('studentNumber');
        student.addEventListener('change', () => {
          const record = visibleStudents.find(s=>s.studentNumber===student.value);
          const available = subjects.filter(s=>s.course===record?.course && s.semester===record?.semester);
          form.elements.namedItem('subjectCode').innerHTML = '<option value="">Select subject</option>' + subjectOptions(available);
        });
      }
      form.querySelector('input, textarea, select').focus();
    } catch (error) {
      if (dialog.open) form.textContent = error.message;
    }
  }

  return { load, open, filter };
};
