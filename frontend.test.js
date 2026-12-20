const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const frontendSource = fs.readFileSync(path.resolve(__dirname, 'js/app.js'), 'utf8');
const frontendConfigSource = fs.readFileSync(path.resolve(__dirname, 'js/config.js'), 'utf8');

function createElement() {
  const classes = new Set();
  return {
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    dataset: {},
    classList: {
      add: (value) => classes.add(value),
      remove: (value) => classes.delete(value),
      contains: (value) => classes.has(value),
      toggle: (value) => classes.has(value) ? (classes.delete(value), false) : (classes.add(value), true),
    },
    setAttribute(name, value) { this[name] = value; },
    querySelector() { return createElement(); },
    querySelectorAll() { return []; },
    focus() {},
    remove() {},
  };
}

function createFrontend(page, fetchMock, apiBaseUrl = '/api', pathname = '/admin.html') {
  const elements = new Map();
  const listeners = new Map();
  const storage = new Map();
  const select = (selector) => {
    if (!elements.has(selector)) elements.set(selector, createElement());
    return elements.get(selector);
  };
  const document = {
    documentElement: createElement(),
    body: { dataset: { page } },
    querySelector: select,
    querySelectorAll: () => [],
    addEventListener: (name, callback) => listeners.set(name, callback),
  };
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  const location = { pathname, replacedWith: '', replace(value) { this.replacedWith = value; } };
  const window = {
    innerWidth: 1200,
    matchMedia: () => ({ addEventListener() {} }),
    addEventListener() {},
    history: { replaceState(_data, _title, path) { location.replacedWith = path; } },
    location,
    SMART_CAMPUS_CONFIG: { apiBaseUrl },
    clearTimeout() {},
    setTimeout() { return 1; },
  };
  const context = {
    document,
    TypeError,
    localStorage,
    window,
    location,
    fetch: fetchMock,
    setTimeout: window.setTimeout,
    clearTimeout: window.clearTimeout,
    console,
  };

  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, 'js/admin.js'), 'utf8'), context);
  vm.runInNewContext(frontendSource, context, { filename: 'js/app.js' });
  return { elements, listeners, location, storage, select };
}

test('uses the shared local Express API base URL for frontend requests', async () => {
  const configContext = { window: {} };
  vm.runInNewContext(frontendConfigSource, configContext, { filename: 'js/config.js' });
  const apiBaseUrl = configContext.window.SMART_CAMPUS_CONFIG.apiBaseUrl;
  assert.equal(apiBaseUrl, 'http://localhost:3000/api');

  const calls = [];
  const frontend = createFrontend('dashboard', async (url, options) => {
    calls.push({ url, options });
    return response({}, 401);
  }, apiBaseUrl);
  await flush();

  assert.equal(calls[0].url, 'http://localhost:3000/api/dashboard');
  assert.equal(calls[0].options.credentials, 'include');
  assert.equal(calls[0].options.cache, 'no-store');
});

function response(data, status = 200) {
  return { headers: { get: () => null }, ok: status >= 200 && status < 300, status, async json() { return { data }; } };
}

async function flush() {
  await new Promise((resolve) => setImmediate(resolve));
}

test('renders API-backed dashboard content and uses authenticated API endpoints', async () => {
  const calls = [];
  const fetchMock = async (url) => {
    calls.push(url);
    assert.equal(url, '/api/dashboard');
    const overview = {
      announcements: [
        { id: 1, title: 'Exam schedule', body: 'Schedule published', category: 'Academic', publishedAt: 'Oct 21, 2026', isRead: false },
        { id: 2, title: 'Library hours', body: 'Extended hours', category: 'Campus', publishedAt: 'Oct 20, 2026', isRead: true },
      ],
      attendance: { attendancePercent: 85, attendedClasses: 17, totalClasses: 20, subjects: [{ code: 'CS204', name: 'Data Structures', attendancePercent: 85, attendedClasses: 17, totalClasses: 20 }] },
      assignments: [
        { id: 1, title: 'Tree assignment from API', subject: 'Data Structures', dueAt: '2026-10-24T23:59:00', status: 'Pending' },
        { id: 2, title: 'Submitted assignment', subject: 'Database Systems', dueAt: '2026-10-20T23:59:00', status: 'Submitted' },
      ],
      events: [
        { id: 1, title: 'TechNova from API', description: 'Campus demos', eventType: 'Technology', startsAt: '2026-10-29T10:00:00', location: 'Auditorium', registered: false },
        { id: 2, title: 'Cultural Night from API', description: 'Campus arts', eventType: 'Campus life', startsAt: '2026-11-02T18:00:00', location: 'Quadrangle', registered: true },
      ],
      timetable: [{ id: 1, subject: 'Data Structures', dayOfWeek: 1, startTime: '09:00', endTime: '10:00', room: 'A-204', classType: 'Lecture' }],
    };
    return response({ user: { role: 'student', email: 'aarav@example.test', student: { name: 'Aarav Sharma', course: 'B.Tech Computer Science', semester: 'Semester 4' } }, overview });
  };

  const frontend = createFrontend('dashboard', fetchMock);
  await flush();
  assert.match(frontend.select('#page-content').innerHTML, /Tree assignment from API/);
  assert.match(frontend.select('#page-content').innerHTML, /TechNova from API/);
  assert.match(frontend.select('#page-content').innerHTML, /class="stat-value">85%/);
  assert.match(frontend.select('#page-content').innerHTML, /class="stat-value">2<\/div><div class="stat-meta">For your course and semester/);
  assert.match(frontend.select('#page-content').innerHTML, /class="stat-value">2<\/div><div class="stat-meta">Registration is open/);
  assert.match(frontend.select('#page-content').innerHTML, /class="stat-value">1<\/div><div class="stat-meta">Unread campus notices/);
  assert.deepEqual(calls, ['/api/dashboard']);
});

test('shows data empty states for successful empty dashboard responses', async () => {
  const fetchMock = async (url) => {
    assert.equal(url, '/api/dashboard');
    const overview = {
      announcements: [],
      attendance: { attendancePercent: 0, attendedClasses: 0, totalClasses: 0, subjects: [] },
      assignments: [],
      events: [],
      timetable: [],
    };
    return response({ user: { role: 'student', email: 'gojo@example.test', student: { name: 'Gojo Sataro', course: 'B.Tech Computer Science', semester: 'Semester 4' } }, overview });
  };

  const frontend = createFrontend('dashboard', fetchMock);
  await flush();
  const dashboard = frontend.select('#page-content').innerHTML;
  assert.match(dashboard, /class="stat-value">0%/);
  assert.match(dashboard, /Attendance records are not available yet/);
  assert.match(dashboard, /No assignments yet/);
  assert.match(dashboard, /No upcoming events/);
  assert.match(dashboard, /No announcements yet/);
  assert.doesNotMatch(dashboard, /We could not load this page/);
});

test('refreshes dashboard attendance from the backend on demand', async () => {
  const calls = [];
  let attendancePercent = 90;
  const fetchMock = async (url, options) => {
    calls.push({ url, options });
    assert.equal(url, '/api/dashboard');
    return response({
      user: { role: 'student', email: 'aarav@example.test', student: { name: 'Aarav Sharma', course: 'B.Tech Computer Science', semester: 'Semester 4' } },
      overview: {
        announcements: [], assignments: [], events: [], timetable: [],
        attendance: { attendancePercent, attendedClasses: attendancePercent === 90 ? 18 : 19, totalClasses: 20, subjects: [] },
      },
    });
  };

  const frontend = createFrontend('dashboard', fetchMock);
  await flush();
  assert.match(frontend.select('#page-content').innerHTML, /class="stat-value">90%/);
  assert.equal(calls.filter((call) => call.url === '/api/dashboard').length, 1);

  attendancePercent = 95;
  const refreshButton = { dataset: { action: 'dashboard-refresh' }, disabled: false, textContent: 'Refresh dashboard' };
  await frontend.listeners.get('click')({ target: { closest: () => refreshButton } });

  assert.equal(calls.filter((call) => call.url === '/api/dashboard').length, 2);
  assert(calls.filter((call) => call.url === '/api/dashboard').every((call) => call.options.cache === 'no-store'));
  assert.match(frontend.select('#page-content').innerHTML, /class="stat-value">95%/);
});

test('validates login fields and submits valid credentials to the API', async () => {
  const calls = [];
  const frontend = createFrontend('login', async (url, options) => {
    calls.push({ url, options });
    const user = { id: 2, role: 'student', student: { name: 'Test student' } };
    if (url === '/api/dashboard') return response({ user, overview: { announcements: [], attendance: { subjects: [] }, assignments: [], events: [], timetable: [] } });
    return response(user);
  });
  const submit = frontend.listeners.get('submit');
  let prevented = false;
  const submitButton = createElement();
  const form = {
    id: 'login-form',
    querySelector: () => submitButton,
    elements: { namedItem: (name) => ({ identity: { value: 'STU-2024-0187' }, password: { value: '', focus() {} } })[name] },
  };

  await submit({ target: form, preventDefault() { prevented = true; } });
  assert(prevented);
  assert.equal(calls.length, 0);
  assert.match(frontend.select('#login-error').textContent, /enter your password/i);

  form.elements.namedItem = (name) => ({ identity: { value: 'STU-2024-0187' }, password: { value: 'legacy-pass' } })[name];
  await submit({ target: form, preventDefault() {} });
  assert.equal(calls[0].url, '/api/auth/login');
  assert.equal(JSON.parse(calls[0].options.body).identity, 'STU-2024-0187');
  assert.equal(JSON.parse(calls[0].options.body).password, 'legacy-pass');
  assert.equal(frontend.location.replacedWith, '/index.html');
  assert.match(frontend.select('#login-error').textContent, /sign in successful/i);
  assert.equal(submitButton.disabled, true);
  assert.equal(submitButton.textContent, 'Signed in');
});

test('renders the redesigned login page with the existing accessible sign-in fields', async () => {
  const frontend = createFrontend('login', async () => response({ role: 'student' }));
  await flush();
  const login = frontend.select('#app').innerHTML;
  assert.match(login, /class="login-screen"/);
  assert.match(login, /class="login-brand-panel"/);
  assert.match(login, /id="login-form"/);
  assert.match(login, /id="login-id"/);
  assert.match(login, /id="login-password"/);
  assert.match(login, /id="login-error"/);
  assert.match(login, /Sign in to your campus account/);
});

test('renders the admin dashboard from role-protected API data', async () => {
  const calls = [];
  const fetchMock = async (url) => {
    calls.push(url);
    const responses = {
      '/api/auth/me': { role: 'admin', email: 'admin@example.test', student: null },
      '/api/admin/overview': { studentCount: 4, subjectCount: 7, upcomingEvents: [], notices: [], assignmentCount: 6, eventCount: 0 },
      '/api/admin/students': [{ studentNumber: 'STU-1', name: 'Directory Student', course: 'Computer Science', semester: 'Semester 1', email: 'student@example.test', attendancePercent: 80 }],
      '/api/admin/audit-log': [],
      '/api/admin/subjects': [{ code: 'CS101', name: 'Foundations', course: 'Computer Science', semester: 'Semester 1' }],
      '/api/admin/assignment-submissions': [{ assignmentId: 2, assignmentTitle: 'Midterm <project>', subjectCode: 'CS101', subjectName: 'Foundations', studentNumber: 'STU-1', studentName: 'Directory Student', dueAt: '2026-11-01T12:00:00', status: 'pending' }],
    };
    return response(responses[url]);
  };

  const overview = createFrontend('admin', fetchMock);
  await flush();
  assert.deepEqual(calls, ['/api/auth/me','/api/admin/overview']);
  assert.match(overview.select('#page-content').innerHTML, /New assignment/);
  assert.doesNotMatch(overview.select('#page-content').innerHTML, /Directory Student|Save status/);
  const students = createFrontend('admin', fetchMock, '/api', '/admin/students');
  await flush();
  assert.match(students.select('#page-content').innerHTML, /Directory Student/);
  assert.match(students.select('#page-content').innerHTML, /Record attendance/);
  for (const label of ['Add student','Edit details','Reset password']) {
    assert(students.select('#page-content').innerHTML.includes(label));
  }
  const work = createFrontend('admin', fetchMock, '/api', '/admin/assignments');
  await flush();
  const dashboard = work.select('#page-content').innerHTML;
  assert.match(dashboard, /Midterm &lt;project&gt;/);
  assert.doesNotMatch(dashboard, /Midterm <project>/);
  assert.match(dashboard, /value="in_progress">In progress/);
  assert.match(dashboard, /Save status/);
  assert(!calls.includes('/api/admin/subjects'));
  assert(!calls.includes('/api/admin/audit-log'));
  const activity = createFrontend('admin', fetchMock, '/api', '/admin/activity');
  await flush();
  assert.match(activity.select('#page-content').innerHTML, /Admin activity/);
  assert(calls.includes('/api/admin/audit-log'));
});

test('student dialogs bind the selected profile, generate valid passwords and hide other controls', async () => {
  const { newPassword } = require('./password-policy');
  const context = { window: {}, crypto: require('node:crypto').webcrypto, clearTimeout };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, 'js/admin.js'), 'utf8'), context);
  const record = { id:42, name:'Sample Student', studentNumber:'STU-42', phone:'5550142',
    email:'student42@example.test', course:'Computer Science', semester:'Term 1' };
  const events = {};
  const field = () => ({ ...createElement(), select() {},
    addEventListener(event,callback) { events[event] = callback; } });
  const dialog = createElement();
  const form = { ...createElement(), elements: {
    course:field(), semester:field(), newPassword:field(), confirmation:field(), reveal:field(),
  }, querySelector:field };
  dialog.querySelector = () => form;
  const portal = context.window.createAdminPortal({
    request: async path => path === '/admin/students' ? [record] : [],
    content:createElement, escapeHtml:String, navIcon:()=>'', showDialog:()=>dialog,
  });
  await portal.load('students');
  portal.studentDialog('student-add');
  assert.match(form.innerHTML,/Create student/);
  for (let i = 0; i < 20; i++) {
    events.click();
    const generated = form.elements.newPassword.value;
    assert.equal(generated.length,12);
    assert(newPassword.safeParse(generated).success);
    assert.equal(form.elements.confirmation.value,generated);
  }
  portal.studentDialog('student-edit','42');
  assert.equal(form.dataset.studentId,42);
  assert.match(form.innerHTML,/student42@example.test/);
  assert.doesNotMatch(form.innerHTML,/newPassword/);
  portal.studentDialog('student-reset','42');
  assert.match(form.innerHTML,/sign the student out/);
  assert.doesNotMatch(form.innerHTML,/name="email"/);
});

test('the directory submits only the fields needed by each student action', async () => {
  const writes = [];
  const admin = createFrontend('admin', async (url, options) => {
    if (options.body) {
      writes.push([url, options.method, JSON.parse(options.body)]);
      return response({success:true});
    }
    if (url === '/api/auth/me') return response({role:'admin',email:'admin@example.test'});
    return response([]);
  }, '/api', '/admin/students');
  await flush();
  const details = { studentNumber:'STU-22', name:'Student Test', email:'test@example.test',
    phone:'5550182', course:'B.Sc IT', semester:'Semester 4' };
  const newPassword = 'Campus!234';
  async function submit(type, confirmation) {
    const values = { ...details, newPassword, confirmation };
    const form = {
      dataset:{form:type,studentId:'22'}, reportValidity:()=>true, reset(){},
      elements:{namedItem:key=>({value:values[key]})},
    };
    await admin.listeners.get('submit')({target:form,preventDefault(){}});
  }
  await submit('student-add','mismatch');
  await submit('student-add',newPassword);
  await submit('student-edit');
  await submit('student-reset',newPassword);
  assert.deepEqual(writes,[
    ['/api/admin/students','POST',{...details,newPassword}],
    ['/api/admin/students/22','PUT',details],
    ['/api/admin/students/22/password','POST',{newPassword}],
  ]);
});

test('admin publishing forms send the class, notice and event fields and reload the dashboard', async () => {
  const writes = [];
  let reloads = 0;
  const admin = createFrontend('admin', async (url, options) => {
    if (options.method === 'POST') {
      writes.push([url, JSON.parse(options.body)]);
      return response({ id: 1 }, 201);
    }
    if (url === '/api/auth/me') return response({ role: 'admin', email: 'admin@example.test' });
    if (url === '/api/admin/overview') {
      reloads++;
      return response({ studentCount: 1, subjectCount: 1, upcomingEvents: [], notices: [], assignmentCount: 6, eventCount: 0 });
    }
    return response([]);
  });
  await flush();

  const dueAt = '2030-05-01T10:15';
  const tasks = [
    ['assignment', '/api/assignments', { subjectCode: 'CS101', title: 'Lab report', description: 'Discuss the results', dueAt }],
    ['announcement', '/api/announcements', { title: 'New lab hours', body: 'Open until 5', category: 'Academic' }],
    ['event', '/api/events', { title: 'Open day', description: 'Meet the team', startsAt: dueAt, location: 'Hall', eventType: 'Campus' }],
    ['timetable', '/api/timetable', { subjectCode: 'CS101', dayOfWeek: '2', startTime: '10:15', endTime: '11:15', room: 'A1', classType: 'Lab' }],
    ['attendance', '/api/attendance/records', { studentNumber: 'STU-1', subjectCode: 'CS101', classDate: '2030-05-01', attended: true }],
  ];
  for (const [type, path, values] of tasks) {
    const form = {
      dataset: { form: type }, reportValidity: () => true, reset() {},
      elements: { namedItem: (name) => ({ value: values[name], checked: values[name] === true }) },
    };
    await admin.listeners.get('submit')({ target: form, preventDefault() {} });
    const expected = { ...values };
    if (type === 'event') expected.startsAt = new Date(dueAt).toISOString();
    if (type === 'timetable') expected.dayOfWeek = 2;
    assert.deepEqual(writes.shift(), [path, expected]);
    assert.equal(admin.select('#app-message').textContent, 'Changes saved successfully.');
  }
  assert.equal(writes.length, 0);
  assert.equal(reloads, 1 + tasks.length);
});

test('saves an admin assignment status and refreshes the dashboard with a success message', async () => {
  const calls = [];
  let status = 'pending';
  const fetchMock = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === '/api/auth/me') return response({ role: 'admin', email: 'admin@example.test', student: null });
    if (url === '/api/admin/overview') return response({ studentCount: 1, subjectCount: 1, upcomingEvents: [], notices: [], assignmentCount: 6, eventCount: 0 });
    if (url === '/api/admin/students') return response([]);
    if (url === '/api/admin/subjects' || url === '/api/admin/audit-log') return response([]);
    if (url === '/api/admin/assignment-submissions') {
      return response([{ assignmentId: 12, assignmentTitle: 'Project', subjectCode: 'CS101', subjectName: 'Foundations', studentNumber: 'STU-1', studentName: 'Student One', dueAt: '2026-11-01T12:00:00', status }]);
    }
    if (url === '/api/assignments/12/status') {
      status = JSON.parse(options.body).status;
      return response({ id: 12, studentNumber: 'STU-1', status });
    }
    throw new Error(`Unexpected test fetch: ${url}`);
  };

  const frontend = createFrontend('admin', fetchMock, '/api', '/admin/assignments');
  await flush();
  const row = { querySelector: () => ({ value: 'submitted' }) };
  const button = {
    dataset: { action: 'assignment-status-save', assignmentId: '12', studentNumber: 'STU-1' },
    disabled: false,
    closest: (selector) => selector === '[data-submission-row]' ? row : null,
  };
  await frontend.listeners.get('click')({ target: { closest: () => button } });

  const update = calls.find((call) => call.url === '/api/assignments/12/status');
  assert.equal(update.options.method, 'PUT');
  assert.deepEqual(JSON.parse(update.options.body), { studentNumber: 'STU-1', status: 'submitted' });
  assert.equal(calls.filter((call) => call.url === '/api/admin/assignment-submissions').length, 2);
  assert.match(frontend.select('#page-content').innerHTML, /value="submitted" selected/);
  assert.equal(frontend.select('#app-message').textContent, 'Assignment status saved successfully.');
});

test('shows a loading state while the login request is pending', async () => {
  let resolveRequest;
  const user = { id: 7, role: 'student', student: { name: 'Test student' } };
  const frontend = createFrontend('login', async (url) => {
    if (url === '/api/dashboard') return response({ user, overview: { announcements: [], attendance: { subjects: [] }, assignments: [], events: [], timetable: [] } });
    return new Promise((resolve) => { resolveRequest = resolve; });
  });
  const submitButton = createElement();
  const form = {
    id: 'login-form',
    querySelector: () => submitButton,
    elements: {
      namedItem: (name) => ({ identity: { value: 'student@example.test' }, password: { value: 'a-registered-password' } })[name],
    },
  };

  const submitPromise = frontend.listeners.get('submit')({ target: form, preventDefault() {} });
  assert.equal(submitButton.disabled, true);
  assert.equal(submitButton.textContent, 'Signing in…');
  assert.equal(submitButton['aria-busy'], 'true');

  resolveRequest(response(user));
  await submitPromise;
  assert.equal(frontend.location.replacedWith, '/index.html');
});

test('shows invalid-credential and network errors and restores the sign-in button', async () => {
  const invalidCredentials = createFrontend('login', async () => ({
    ok: false,
    status: 401,
    headers: { get: () => null },
    async json() { return { error: 'The student ID/email or password is incorrect.' }; },
  }));
  const submitButton = createElement();
  const form = {
    id: 'login-form',
    querySelector: () => submitButton,
    elements: {
      namedItem: (name) => ({ identity: { value: 'student@example.test' }, password: { value: 'a-registered-password' } })[name],
    },
  };

  await invalidCredentials.listeners.get('submit')({ target: form, preventDefault() {} });
  assert.match(invalidCredentials.select('#login-error').textContent, /incorrect/i);
  assert.equal(submitButton.disabled, false);

  const networkFailure = createFrontend('login', async () => { throw new TypeError('Failed to fetch'); });
  await networkFailure.listeners.get('submit')({ target: form, preventDefault() {} });
  assert.match(networkFailure.select('#login-error').textContent, /unable to reach the campus server/i);
  assert.equal(submitButton.disabled, false);
});

test('shows assignment details without admin status controls and preserves event actions', async () => {
  let isRegistered = false;
  const calls = [];
  const fetchMock = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === '/api/auth/me') return response({ role: 'student', email: 'aarav@example.test', student: { name: 'Aarav Sharma' } });
    if (url === '/api/announcements') return response([]);
    if (url === '/api/assignments') return response([{ id: 1, title: 'Tree assignment', description: 'Implement tree traversals.', subject: 'Data Structures', dueAt: '2026-10-24T23:59:00', status: 'Pending' }]);
    if (url.startsWith('/api/events/') && options.method === 'POST') { isRegistered = true; return response({ registered: true }); }
    if (url === '/api/events') return response([{ id: 1, title: 'TechNova', description: 'Campus demos', eventType: 'Technology', startsAt: '2026-10-29T10:00:00', location: 'Auditorium', registered: false }]);
    if (url === '/api/timetable') return response([]);
    throw new Error(`Unexpected test fetch: ${url}`);
  };

  const assignments = createFrontend('assignments', fetchMock);
  await flush();
  assert.match(assignments.select('#assignment-rows').innerHTML, /Tree assignment/);
  assert.match(assignments.select('#assignment-rows').innerHTML, /Implement tree traversals/);
  assert.match(assignments.select('#assignment-rows').innerHTML, /Data Structures/);
  const dueDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  assert(assignments.select('#assignment-rows').innerHTML.includes(dueDate.format(new Date('2026-10-24T23:59:00'))));
  assert.doesNotMatch(assignments.select('#page-content').innerHTML, /assignment-filter|>Status<|>Action</);
  assert.doesNotMatch(assignments.select('#page-content').innerHTML, /Mark submitted|Reopen|assignment-status/);
  assert.equal(calls.some((call) => call.url.includes('/api/assignments/') && call.options.method === 'PUT'), false);

  const events = createFrontend('events', fetchMock);
  await flush();
  await events.listeners.get('click')({
    target: { closest: () => ({ dataset: { action: 'event-registration', id: '1', registered: 'false' } }) },
  });
  assert(calls.some((call) => call.url === '/api/events/1/registration' && call.options.method === 'POST'));
  assert.match(events.select('#event-cards').innerHTML, /Cancel registration/);
});

test('saves profile edits and announcement read state through the API', async () => {
  let savedProfile = { id: 8, studentNumber: 'STU-TEST-001', name: 'Aarav Sharma', course: 'B.Tech Computer Science', semester: 'Semester 4', email: 'aarav@example.test', phone: '+91 90000 00000' };
  let isRead = false;
  const calls = [];
  const fetchMock = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === '/api/auth/me') return response({ role: 'student', email: savedProfile.email, student: savedProfile });
    if (url.startsWith('/api/announcements/') && options.method === 'PUT') { isRead = true; return response({ id: 1, isRead }); }
    if (url === '/api/announcements') return response([{ id: 1, title: 'Exam schedule', body: 'Published', category: 'Academic', publishedAt: 'Oct 21, 2026', isRead }]);
    if (url === '/api/profile' && options.method === 'PATCH') { savedProfile = JSON.parse(options.body); return response({ ...savedProfile, studentNumber: 'STU-TEST-001' }); }
    if (url === '/api/profile') return response(savedProfile);
    throw new Error(`Unexpected test fetch: ${url}`);
  };

  const profile = createFrontend('profile', fetchMock);
  await flush();
  const values = {
    name: 'Updated Student', course: 'B.Tech Computer Science', semester: 'Semester 4',
    email: 'updated@example.test', phone: '+91 90000 00001',
  };
  const form = {
    id: 'profile-form',
    reportValidity: () => true,
    querySelector: () => createElement(),
    elements: { namedItem: (name) => ({ value: values[name] }) },
  };
  await profile.listeners.get('submit')({ target: form, preventDefault() {} });
  assert(calls.some((call) => call.url === '/api/profile' && call.options.method === 'PATCH'));
  assert.match(profile.select('#page-content').innerHTML, /Updated Student/);

  const announcements = createFrontend('announcements', fetchMock);
  await flush();
  await announcements.listeners.get('click')({
    target: { closest: () => ({ dataset: { action: 'announcement-read', id: '1', read: 'false' } }) },
  });
  assert(calls.some((call) => call.url === '/api/announcements/1/read' && call.options.method === 'PUT'));
  assert.match(announcements.select('#notice-list').innerHTML, /Mark unread/);
});
