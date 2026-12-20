(function startSmartCampus() {
  const root = document.querySelector('#app');
  if (!root) return;

  try {
    document.documentElement.dataset.theme = localStorage.getItem('smart-campus.theme') === 'dark' ? 'dark' : 'light';
  } catch {
    document.documentElement.dataset.theme = 'light';
  }

  let page = document.body.dataset.page || 'dashboard';
  const config = window.SMART_CAMPUS_CONFIG || {};
  const apiBase = (config.apiBaseUrl || '/api').replace(/\/$/, '');
  let currentUser = null;
  let profile = null;
  let dashboardData = null;
  let initialDashboard = null;

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

  async function request(path, options = {}) {
    const response = await fetch(`${apiBase}${path}`, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('The campus server returned an unreadable response.');
    }
    if (!response.ok) {
      const failure = new Error(result.error || `Request failed (${response.status}).`);
      failure.requestId = result.requestId || response.headers.get('x-request-id') || '';
      throw failure;
    }
    return result.data;
  }

  function formatDate(value, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? escapeHtml(value) : new Intl.DateTimeFormat(undefined, options).format(date);
  }

  function initials(name) {
    return String(name || 'Student').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  }

  function showMessage(message, kind = 'error') {
    const target = document.querySelector('#app-message');
    if (!target) return;
    target.textContent = message;
    target.className = `app-message ${kind}`;
    target.hidden = false;
  }

  function brand(href) {
    return `<a class="brand" href="${href}"><span class="brand-mark">${navIcon('cap')}</span>Smart Campus</a>`;
  }

  function themeButton() {
    return '<button class="theme-toggle" type="button" data-action="theme-toggle" aria-label="Switch theme"></button>';
  }

  const credit = '<footer class="credit"><button type="button" data-action="about">About Smart Campus</button><span aria-hidden="true">·</span><a href="https://animatedwebs.com/templates/threeui-flow-field?ref=credit">Motion by AnimatedWebs</a></footer>';

  function renderLogin() {
    root.innerHTML = `
      <main class="login-screen">
        <section class="login-brand-panel">
          <canvas class="flow-field-canvas login-flow-field" aria-hidden="true"></canvas>
          ${brand('/login.html')}
          <div class="login-copy">
            <h1>Your campus,<br><em>connected.</em></h1>
            <p>From your next class to your next deadline, keep everything in one place.</p>
          </div>
          <div class="login-art" aria-hidden="true">
            <svg viewBox="0 0 900 380" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <defs>
                <radialGradient id="moonlight">
                  <stop stop-color="#e8ddff" stop-opacity=".25"/>
                  <stop offset="1" stop-color="#bda5ff" stop-opacity="0"/>
                </radialGradient>
                <path id="spark" d="M0-12Q1-1 10 0 1 1 0 12-1 1-10 0-1-1 0-12Z"/>
              </defs>
              <g class="day-sky">
                <g fill="#ffbd30" class="sun-halo">
                  <circle cx="729" cy="100" r="136" opacity=".12"/>
                  <circle cx="729" cy="100" r="117" opacity=".23"/>
                </g>
                <circle cx="729" cy="100" r="98" fill="#ffbc31"/>
                <path class="birds" stroke="currentColor" stroke-width="3" d="M588 81q9-3 15 6 3-10 13-11m-49 19q7-1 12 5 4-9 10-9m43-41q8-1 12 6 5-10 12-10"/>
              </g>
              <g class="night-sky">
                <g class="moon">
                  <circle cx="729" cy="66" r="136" fill="url(#moonlight)"/>
                  <path d="M736 5A63 63 0 1 0 790 85 51 51 0 0 1 736 5Z" fill="#fff1c3"/>
                  <g fill="#e9ca91" opacity=".52">
                    <circle cx="692" cy="63" r="8"/><circle cx="699" cy="46" r="3.5"/>
                    <circle cx="720" cy="105" r="6"/><circle cx="735" cy="110" r="3"/>
                  </g>
                </g>
                <g class="stars" fill="#ffe7a3">
                  <use href="#spark" x="762" y="40"/><use href="#spark" x="593" y="77"/>
                  <circle cx="150" cy="14" r="2.5"/><circle cx="542" cy="46" r="2.5"/>
                  <circle cx="819" cy="65" r="3"/><circle cx="629" cy="19" r="2"/>
                </g>
                <g class="stars" fill="#f3eaff">
                  <use href="#spark" x="826" y="15"/><use href="#spark" x="634" y="45"/>
                  <use href="#spark" x="207" y="30"/>
                  <circle cx="80" cy="11" r="2"/><circle cx="783" cy="57" r="2.5"/>
                  <circle cx="567" cy="17" r="2"/><circle cx="854" cy="84" r="2.5"/>
                </g>
              </g>
              <g class="paper-flight">
                <path d="M-20 83Q92 17 186 73C263 123 299 33 244 51S261 152 358 40" stroke="currentColor" stroke-width="2" stroke-dasharray="6 8"/>
                <path d="M325 31L382 10 358 63l-8-20Z" fill="#fffcf1" stroke="#2a2331" stroke-width="2.3"/>
                <path d="M350 43l32-33-40 28-2 12 10-7" fill="#a98ae5" stroke="#2a2331" stroke-width="2"/>
              </g>
            </svg>
          </div>
        </section>
        <section class="login-panel" aria-labelledby="sign-in-heading">
          ${themeButton()}
          <form id="login-form" class="login-form" novalidate>
            <h2 id="sign-in-heading">Welcome back</h2>
            <p>Sign in to your campus account.</p>
            <div id="login-error" class="app-message error" role="alert" hidden></div>
            <div class="field">
              <label for="login-id">Student ID or email</label>
              <div class="input-group">${navIcon('profile')}
                <input class="input" id="login-id" name="identity" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Enter your ID or email" required>
              </div>
            </div>
            <div class="field">
              <label for="login-password">Password</label>
              <div class="input-group">${navIcon('lock')}
                <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required>
                <button type="button" data-action="password" aria-label="Show password" aria-controls="login-password">${navIcon('eye')}</button>
              </div>
            </div>
            <button class="btn btn-primary" type="submit">Sign in</button>
            <details class="login-help">
              <summary>Need help signing in?</summary>
              <p>Use your student ID or campus email. If you need an account or a password reset, contact your campus administrator.</p>
            </details>
          </form>
          ${credit}
        </section>
      </main>`;
    window.SmartCampusFlowField?.mount(document.querySelector('.login-flow-field'), { particleCount: 1800, mouseRadius: 150, mouseForce: 2.5 });
    updateThemeButtons();
  }

  const navItems = [
    ['dashboard', 'Dashboard', '/index.html'],
    ['attendance', 'Attendance', '/attendance.html'],
    ['assignments', 'Assignments', '/assignments.html'],
    ['timetable', 'Timetable', '/timetable.html'],
    ['events', 'Events', '/events.html'],
    ['announcements', 'Announcements', '/announcements.html'],
    ['profile', 'My profile', '/profile.html'],
    ['settings', 'Settings', '/settings.html'],
  ];

  function navIcon(key) {
    const icons = {
      edit: '<path d="m14 5 5 5M4 15 16.5 2.5a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1z"/>',
      addStudent: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2M19 6v8m-4-4h8"/>',
      students: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 5a3 3 0 0 1 0 6m1 3q5 0 5 6"/>',
      work: '<rect x="4" y="4" width="16" height="18" rx="3"/><rect x="8" y="2" width="8" height="5" rx="2" fill="var(--surface)"/><path d="m8 14 3 3 5-6"/>',
      ticket: '<path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v3m0 3v2m0 3v3"/>',
      activity: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2"/>',
      search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
      cap: '<path d="m1 9 11-5 11 5-11 5zM5 11v6q7 5 14 0v-6M22 10v7" stroke-width="2"/>',
      lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4v3"/>',
      eye: '<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/>',
      hidden: '<path d="m3 3 18 18M5 6q-2 2-3 6 7 11 15 6M9 4q8-2 13 8l-2 3M10 10a3 3 0 0 0 4 4"/>',
      moon: '<path d="M21 14A9.2 9.2 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z"/>',
      menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
      close: '<path d="M5 5l14 14M5 19 19 5"/>',
      refresh: '<path d="M4 10a8 8 0 0 1 14-4l2 3m0-6v6h-6M20 14a8 8 0 0 1-14 4l-2-3m0 6v-6h6"/>',
      dashboard: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
      attendance: '<path d="M4 19V5M4 19h17"/><path d="M8 15v-4m4 4V7m4 8v-6m4 6V4"/>',
      assignments: '<path d="M7 4h10M7 8h10M7 12h7M6 3h12a2 2 0 0 1 2 2v14H4V5a2 2 0 0 1 2-2z"/>',
      timetable: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
      events: '<path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/><circle cx="12" cy="12" r="5"/>',
      announcements: '<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
      profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2A1.7 1.7 0 0 0 8 17.4l-.1.1a1.7 1.7 0 0 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4.2a1.7 1.7 0 0 1 0-3.4h.2A1.7 1.7 0 0 0 5.6 8l-.1-.1a1.7 1.7 0 0 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2v-.2a1.7 1.7 0 0 1 3.4 0v.2A1.7 1.7 0 0 0 17.2 6l.1-.1a1.7 1.7 0 0 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.4.3z"/>',
      admin: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/>',
      logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
    };
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key] || icons.dashboard}</svg>`;
  }

  function renderShell() {
    window.SmartCampusFlowField?.unmount();
    const isAdmin = currentUser.role === 'admin';
    const links = isAdmin ? adminNav : navItems;
    const activeKey = isAdmin ? adminView()[0] : page;
    const displayName = currentUser.student?.name || currentUser.email;
    root.innerHTML = `
      <div class="app-shell">
        <button class="menu-shade" type="button" tabindex="-1" data-action="menu" aria-label="Close menu"></button>
        <aside class="sidebar" id="sidebar">
          <div class="sidebar-head">${brand(isAdmin ? '/admin.html' : '/index.html')}
            <button type="button" class="icon-button mobile-menu" data-action="menu" aria-label="Close navigation">${navIcon('close')}</button>
          </div>
          <p class="nav-label">${isAdmin ? 'Administration' : 'Student portal'}</p>
          <nav class="nav-list" aria-label="Main navigation">
            ${links.map(([key, label, href, icon]) => `<a class="nav-link${activeKey === key ? ' active' : ''}" href="${href}"${activeKey === key ? ' aria-current="page"' : ''}>${navIcon(icon || key)}<span>${escapeHtml(label)}</span></a>`).join('')}
          </nav>
          <div class="nav-bottom">
            ${isAdmin ? `<button class="nav-link" type="button" data-action="change-password">${navIcon('lock')}<span>Change password</span></button>` : ''}
            <button class="nav-link logout-button" type="button" data-action="logout">${navIcon('logout')}<span>Sign out</span></button>
            ${isAdmin ? '' : `<a class="sidebar-promo" href="/timetable.html">${navIcon('timetable')}<span>Weekly timetable</span><span aria-hidden="true">↗</span></a>`}
          </div>
        </aside>
        <main class="main">
          <header class="topbar">
            <div class="topbar-left"><button class="icon-button mobile-menu" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="sidebar" data-action="menu">${navIcon('menu')}</button><p class="page-title">${escapeHtml(page === 'admin' ? 'Admin portal' : page === 'dashboard' ? 'Student dashboard' : 'Student portal')}</p></div>
            ${themeButton()}
            <div class="student-menu"><span class="avatar">${escapeHtml(initials(displayName))}</span><div><b>${escapeHtml(displayName)}</b><span>${isAdmin ? 'Administrator' : escapeHtml(currentUser.student?.studentNumber || currentUser.email)}</span></div></div>
          </header>
          <div id="app-message" class="app-message" role="status" hidden></div>
          <section id="page-content" tabindex="-1" class="content" aria-live="polite"><p class="loading-state">Loading your campus information…</p></section>
          ${credit}
        </main>
      </div>`;
    updateThemeButtons();
    applySetting('compact', preference('compact'));
    applySetting('welcome', preference('welcome'));
  }

  function content() {
    return document.querySelector('#page-content');
  }

  function emptyState(message) {
    return `<p class="empty-state">${escapeHtml(message)}</p>`;
  }

  function stat(label, value, meta) {
    return `<article class="card stat-card"><div class="stat-top">${escapeHtml(label)}</div><div class="stat-value">${escapeHtml(value)}</div><div class="stat-meta">${escapeHtml(meta)}</div></article>`;
  }

  function attendanceMarkup(data) {
    if (!data.subjects?.length) {
      return emptyState('Attendance records are not available yet.');
    }
    return data.subjects.map((subject) => `
      <div class="progress-item">
        <span class="subject">${escapeHtml(subject.code)} · ${escapeHtml(subject.name)}</span>
        <div class="progress" aria-label="${escapeHtml(subject.attendancePercent)}% attendance"><span${subject.attendancePercent < 75 ? ' class="low"' : ''} style="width:${Math.min(100, Math.max(0, Number(subject.attendancePercent) || 0))}%"></span></div>
        <span class="percent">${escapeHtml(subject.attendancePercent)}%</span>
      </div>`).join('');
  }

  function renderAttendance(data, target = '#attendance-subjects') {
    const markup = attendanceMarkup(data);
    const element = document.querySelector(target);
    if (element) element.innerHTML = markup;
    return markup;
  }

  function assignmentMarkup(rows, allowSubmit = false) {
    if (!rows.length) {
      return emptyState('No assignments yet.');
    }
    return rows.map((assignment) => `
      <article class="assignment-card card">
        <div class="list-copy"><span class="badge blue">${escapeHtml(assignment.subjectCode || assignment.subject || 'Course')}</span><span class="badge ${String(assignment.status || 'Pending').toLowerCase() === 'submitted' ? 'status-success' : String(assignment.status || 'Pending').toLowerCase() === 'in progress' ? 'status-progress' : 'status-pending'}">${escapeHtml(assignment.status || 'Pending')}</span></div>
        <h3>${escapeHtml(assignment.title)}</h3><p>${escapeHtml(assignment.description || '')}</p>
        <div class="card-foot"><span>${escapeHtml(assignment.subject || assignment.subjectCode || '')}</span><span>Due ${formatDate(assignment.dueAt)}</span></div>
        ${allowSubmit && Date.parse(assignment.dueAt) >= Date.now() ? `<form class="assignment-submit-form" data-form="assignment-submission" data-assignment-id="${escapeHtml(assignment.id)}"><label class="field"><span>Your response</span><textarea class="input" name="submissionText" rows="4" maxlength="5000" required placeholder="Write your assignment response">${escapeHtml(assignment.submissionText || '')}</textarea></label><button class="btn btn-primary" type="submit">${assignment.status.toLowerCase() === 'submitted' ? 'Update submission' : 'Submit assignment'}</button></form>` : ''}
        ${allowSubmit && assignment.submissionText ? `<div class="submission-preview"><b>Your submitted response</b><p>${escapeHtml(assignment.submissionText)}</p></div>` : ''}
      </article>`).join('');
  }

  function renderAssignments(rows, target = '#assignment-rows', allowSubmit = false) {
    const markup = assignmentMarkup(rows, allowSubmit);
    const element = document.querySelector(target);
    if (element) element.innerHTML = markup;
    return markup;
  }

  function eventMarkup(rows) {
    if (!rows.length) {
      return emptyState('No upcoming events.');
    }
    return rows.map((event) => `
      <article class="event-card card">
        <div class="event-date">${formatDate(event.startsAt, { month: 'short', day: 'numeric' })}</div>
        <span class="badge blue">${escapeHtml(event.eventType || 'Campus')}</span>
        <h3>${escapeHtml(event.title)}</h3><p>${escapeHtml(event.description || '')}</p>
        <div class="card-foot"><span>${escapeHtml(event.location)}</span>
          <button class="btn ${event.registered ? 'btn-secondary' : 'btn-primary'}" type="button" data-action="event-registration" data-id="${escapeHtml(event.id)}" data-registered="${Boolean(event.registered)}">${event.registered ? 'Cancel registration' : 'Register'}</button>
        </div>
      </article>`).join('');
  }

  function renderEvents(rows, target = '#event-cards') {
    const markup = eventMarkup(rows);
    const element = document.querySelector(target);
    if (element) element.innerHTML = markup;
    return markup;
  }

  function announcementMarkup(rows) {
    if (!rows.length) {
      return emptyState('No announcements yet.');
    }
    return rows.map((notice) => `
      <article class="notice${notice.isRead ? '' : ' unread'}">
        <div class="list-icon" aria-hidden="true">i</div><div class="notice-content">
          <span class="badge">${escapeHtml(notice.category)}</span><div class="notice-title">${escapeHtml(notice.title)}</div>
          <p>${escapeHtml(notice.body)}</p><div class="notice-meta">${escapeHtml(notice.publishedAt || '')}</div>
        </div>
        <div class="notice-actions"><button class="btn btn-secondary" type="button" data-action="announcement-read" data-id="${escapeHtml(notice.id)}" data-read="${Boolean(notice.isRead)}">${notice.isRead ? 'Mark unread' : 'Mark read'}</button></div>
      </article>`).join('');
  }

  function renderAnnouncements(rows, target = '#notice-list') {
    const markup = announcementMarkup(rows);
    const element = document.querySelector(target);
    if (element) element.innerHTML = markup;
    return markup;
  }

  function timetableMarkup(rows) {
    if (!rows.length) {
      return emptyState('No timetable entries are available yet.');
    }
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    return rows.map((entry) => `
      <div class="schedule-row"><span class="time">${escapeHtml(entry.startTime)}–${escapeHtml(entry.endTime)}</span><span class="timeline-mark"></span>
        <div><b>${escapeHtml(entry.subject)}</b><small>${escapeHtml(days[entry.dayOfWeek - 1] || 'Class')} · ${escapeHtml(entry.classType || 'Lecture')}</small></div>
        <span class="room">${escapeHtml(entry.room)}</span>
      </div>`).join('');
  }

  function renderTimetable(rows, target = '#timetable-rows') {
    const markup = timetableMarkup(rows);
    const element = document.querySelector(target);
    if (element) element.innerHTML = markup;
    return markup;
  }

  // Decorative line art sits below the tile text, including when titles wrap.
  function featureArt(key) {
    const art = {
      progress: '<g transform="rotate(-20 67 62)"><circle cx="67" cy="62" r="49"/><ellipse cx="67" cy="62" rx="24" ry="49"/><path d="M18 62h98M26 36q41 13 82 0M26 88q41-13 82 0M67 13v98"/></g>',
      work: '<g transform="rotate(16 61 45)"><rect x="29" y="16" width="65" height="86" rx="5"/><path d="M39 16v86M49 35h33M49 45h24M25 26h9m-9 12h9m-9 12h9m-9 12h9"/></g><path d="M66 65 106 9l11 8-40 56-17 10zM66 65l11 8m23-56 11 8"/>',
      campus: '<path d="M6 81V55l30-12M75 83V54l39-12v43M37 85V32h38v53m-42-53h46L56 15Z M56 15V1l16 4-16 4M32 59h48m-36 9v11m12-11v11m12-11v11M15 61v9m12-9v9m59-13v11m11-11v11"/><circle cx="56" cy="46" r="10"/><path d="M56 40v6l5 2"/>',
    };
    return `<svg class="feature-art" aria-hidden="true" viewBox="0 0 120 80" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${art[key]}</svg>`;
  }

  function renderDashboard(data) {
    dashboardData = data;
    const attendance = Number(data.attendance.attendancePercent) || 0;
    const unread = data.announcements.filter((notice) => !notice.isRead).length;
    const nextAssignment = data.assignments.find((item) => item.status !== 'Submitted' && Date.parse(item.dueAt) >= Date.now());
    const nextEvent = data.events[0];
    const target = content();
    target.innerHTML = `
      <section class="dashboard-hero">
        <canvas class="flow-field-canvas dashboard-flow-field" aria-hidden="true"></canvas>
        <div class="dashboard-hero-copy">
          <span class="hero-kicker">${navIcon('timetable')}${formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          <h1><span>Welcome back, <br></span>${escapeHtml(currentUser.student?.name || 'Student')}</h1>
          <p>${escapeHtml(currentUser.student?.course || '')} · ${escapeHtml(currentUser.student?.semester || '')}</p>
          <button class="btn hero-button" type="button" data-action="dashboard-refresh">${navIcon('refresh')}Refresh overview</button>
        </div>
        <div class="hero-feature-grid">
          <a class="hero-feature feature-yellow" href="/attendance.html"><span class="hero-feature-index">01 / PROGRESS</span><strong>${attendance}%</strong><span>Attendance</span><small>${Number(data.attendance.attendedClasses) || 0} of ${Number(data.attendance.totalClasses) || 0} classes</small><i aria-hidden="true">↗</i>${featureArt('progress')}</a>
          <a class="hero-feature feature-purple" href="/assignments.html"><span class="hero-feature-index">02 / NEXT UP</span><strong>${escapeHtml(nextAssignment?.title || 'All caught up')}</strong><span>${nextAssignment ? `Due ${formatDate(nextAssignment.dueAt)}` : 'No upcoming deadlines'}</span><i aria-hidden="true">↗</i>${featureArt('work')}</a>
          <a class="hero-feature feature-paper" href="/events.html"><span class="hero-feature-index">03 / CAMPUS</span><strong>${escapeHtml(nextEvent?.title || 'Campus events')}</strong><span>${nextEvent ? formatDate(nextEvent.startsAt) : 'Discover what is happening'}</span><i aria-hidden="true">↗</i>${featureArt('campus')}</a>
        </div>
      </section>
      <div class="stats-grid">
        ${stat('Attendance', `${attendance}%`, `${data.attendance.attendedClasses || 0} of ${data.attendance.totalClasses || 0} classes attended`)}
        ${stat('Assignments', data.assignments.length, 'For your course and semester')}
        ${stat('Upcoming events', data.events.length, 'Registration is open')}
        ${stat('Unread announcements', unread, 'Unread campus notices')}
      </div>
      <div class="dashboard-grid">
        <article class="card"><div class="card-head"><div><span class="section-kicker">LEARNING</span><h2>Attendance by subject</h2><p>Based on your recorded classes</p></div><a class="link-button" href="/attendance.html">View attendance <span aria-hidden="true">↗</span></a></div><div id="attendance-subjects" class="card-body attendance-list">${attendanceMarkup(data.attendance)}</div></article>
        <article class="card"><div class="card-head"><div><span class="section-kicker">YOUR WEEK</span><h2>Weekly timetable</h2><p>Your scheduled classes by day and time</p></div><a class="link-button" href="/timetable.html">Full timetable <span aria-hidden="true">↗</span></a></div><div id="timetable-rows" class="card-body compact-list">${timetableMarkup(data.timetable)}</div></article>
      </div>
      <div class="lower-grid dashboard-lower">
        <article class="card"><div class="card-head"><div><span class="section-kicker">KEEP MOVING</span><h2>Assignments</h2><p>Upcoming work</p></div><a class="link-button" href="/assignments.html">View all <span aria-hidden="true">↗</span></a></div><div id="assignment-rows" class="card-body compact-list">${assignmentMarkup(data.assignments)}</div></article>
        <article class="card"><div class="card-head"><div><span class="section-kicker">ON CAMPUS</span><h2>Campus events</h2><p>Upcoming activities</p></div><a class="link-button" href="/events.html">Explore events <span aria-hidden="true">↗</span></a></div><div id="event-cards" class="card-body compact-list">${eventMarkup(data.events)}</div></article>
        <article class="card"><div class="card-head"><div><span class="section-kicker">CAMPUS NOTES</span><h2>Announcements</h2><p>Important updates</p></div><a class="link-button" href="/announcements.html">All notices <span aria-hidden="true">↗</span></a></div><div id="notice-list" class="card-body compact-list">${announcementMarkup(data.announcements)}</div></article>
      </div>`;
    window.SmartCampusFlowField?.mount(document.querySelector('.dashboard-flow-field'), { particleCount: 1300, mouseRadius: 120, mouseForce: 1.4 });
  }

  async function loadStudentDashboard() {
    const version = viewVersion;
    const overview = initialDashboard || (await request('/dashboard')).overview;
    if (version !== viewVersion) return;
    initialDashboard = null;
    renderDashboard(overview);
  }

  async function loadStudentPage() {
    const version = viewVersion;
    const target = content();
    if (page === 'dashboard') {
      await loadStudentDashboard();
    } else if (page === 'attendance') {
      const data = await request('/attendance');
      if (version !== viewVersion) return;
      target.innerHTML = `<div class="page-heading"><h1>Attendance overview</h1><p>${data.attendedClasses} of ${data.totalClasses} classes attended</p></div><div class="summary-strip">${stat('Overall attendance', `${data.attendancePercent}%`, 'Across your active subjects')}${stat('Classes attended', data.attendedClasses, 'Present records')}${stat('Total classes', data.totalClasses, 'Recorded sessions')}</div><article class="card"><div class="card-head"><h2>Subject attendance</h2></div><div id="attendance-subjects" class="card-body attendance-list"></div></article>`;
      renderAttendance(data);
    } else if (page === 'assignments') {
      const rows = await request('/assignments');
      if (version !== viewVersion) return;
      target.innerHTML = `<div class="page-heading"><h1>Assignments</h1><p>Review your course work and due dates.</p></div><div class="assignment-grid" id="assignment-rows"></div>`;
      renderAssignments(rows, '#assignment-rows', true);
    } else if (page === 'timetable') {
      const rows = await request('/timetable');
      if (version !== viewVersion) return;
      target.innerHTML = `<div class="page-heading"><h1>Weekly timetable</h1><p>Your scheduled classes by day and time.</p></div><article class="card"><div class="card-body compact-list" id="timetable-rows"></div></article>`;
      renderTimetable(rows);
    } else if (page === 'events') {
      const rows = await request('/events');
      if (version !== viewVersion) return;
      target.innerHTML = `<div class="page-heading"><h1>Campus events</h1><p>Explore upcoming activities and manage your registrations.</p></div><div class="event-grid" id="event-cards"></div>`;
      renderEvents(rows);
    } else if (page === 'announcements') {
      const rows = await request('/announcements');
      if (version !== viewVersion) return;
      target.innerHTML = `<div class="page-heading"><h1>Announcements</h1><p>Important notices from your campus.</p></div><article class="card"><div class="notice-list" id="notice-list"></div></article>`;
      renderAnnouncements(rows);
    } else if (page === 'profile') {
      profile = await request('/profile');
      if (version !== viewVersion) return;
      renderProfile(profile);
    } else {
      renderSettings();
    }
  }

  function renderProfile(data, message = '') {
    profile = data;
    content().innerHTML = `
      <div class="page-heading"><h1>My profile</h1><p>Update the contact details associated with your student account.</p></div>
      ${message ? `<p class="app-message success">${escapeHtml(message)}</p>` : ''}
      <div class="profile-layout"><article class="card profile-card"><div class="profile-avatar">${escapeHtml(initials(data.name))}</div><h2>${escapeHtml(data.name)}</h2><p>${escapeHtml(data.studentNumber)}</p>
        <div class="profile-detail"><span>Course</span><b>${escapeHtml(data.course)}</b></div><div class="profile-detail"><span>Semester</span><b>${escapeHtml(data.semester)}</b></div></article>
        <form id="profile-form" class="card form-card"><div class="form-grid">
          ${profileField('Full name', 'name', data.name)}
          ${profileField('Email address', 'email', data.email, 'email')}
          ${profileField('Phone number', 'phone', data.phone, 'tel')}
          ${profileField('Course', 'course', data.course, 'text', 'readonly')}
          ${profileField('Semester', 'semester', data.semester, 'text', 'readonly')}
          <div class="field full"><label>Student number</label><input class="input" value="${escapeHtml(data.studentNumber)}" readonly></div>
        </div><div class="form-actions"><button class="btn btn-primary" type="submit">Save profile</button></div></form>
      </div>`;
  }

  function profileField(label, name, value, type = 'text', extra = '') {
    return `<div class="field"><label for="profile-${name}">${escapeHtml(label)}</label><input class="input" id="profile-${name}" name="${name}" type="${type}" value="${escapeHtml(value)}" ${extra} required></div>`;
  }

  function renderSettings() {
    content().innerHTML = `
      <div class="page-heading"><h1>Settings</h1><p>Manage your local display preferences and session.</p></div>
      <article class="card"><div class="settings-list">
        <label class="setting-row"><span><b>Compact dashboard</b><small>Use a tighter layout on this device.</small></span><input class="switch" type="checkbox" data-setting="compact"></label>
        <label class="setting-row"><span><b>Show welcome message</b><small>Display your name at the top of the dashboard.</small></span><input class="switch" type="checkbox" data-setting="welcome" checked></label>
        <div class="setting-row"><span><b>Password</b><small>Update your sign-in password.</small></span><button class="btn btn-secondary" type="button" data-action="change-password">Change password</button></div>
        <div class="setting-row"><span><b>Session</b><small>Your sign-in is secured by an HTTP-only session cookie.</small></span><button class="btn btn-secondary" type="button" data-action="logout">Sign out</button></div>
      </div></article>`;
    for (const input of document.querySelectorAll('[data-setting]')) {
      input.checked = preference(input.dataset.setting);
      applySetting(input.dataset.setting, input.checked);
    }
  }

  function preference(name) {
    try {
      const value = localStorage.getItem(`smart-campus.${name}`);
      if (value != null) return value === 'true';
    } catch { /* Use defaults when storage is unavailable. */ }
    return name === 'welcome';
  }

  function applySetting(name, enabled) {
    if (name === 'compact') root.classList.toggle('compact-mode', enabled);
    if (name === 'welcome') root.classList.toggle('hide-welcome', !enabled);
  }

  const adminNav = [
    ['overview','Overview','/admin.html','dashboard'],
    ['students','Students','/admin/students','students'],
    ['assignments','Assignments','/admin/assignments','work'],
    ['timetable','Timetable','/admin/timetable','timetable'],
    ['events','Events','/admin/events','ticket'],
    ['announcements','Announcements','/admin/announcements','announcements'],
    ['activity','Activity log','/admin/activity','activity'],
  ];

  let adminPortal;
  let adminScript;
  let viewVersion = 0;

  function adminView() {
    return adminNav.find(([, , href]) => href === window.location.pathname) || adminNav[0];
  }

  function ensureAdminScript() {
    if (window.createAdminPortal) return;
    if (!adminScript) {
      adminScript = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/js/admin.js';
        script.onload = resolve;
        script.onerror = () => {
          adminScript = null;
          reject(new Error('Unable to load administration tools. Please refresh the page.'));
        };
        document.head.append(script);
      });
    }
    return adminScript;
  }

  async function loadAdminDashboard() {
    const [view, title] = adminView();
    document.title = title + ' | Smart Campus';
    const version = viewVersion;
    const ready = ensureAdminScript();
    if (ready) await ready;
    if (version !== viewVersion) return;
    adminPortal ||= window.createAdminPortal({
      request, escapeHtml, formatDate, navIcon, content, emptyState, timetableMarkup, showDialog, showMessage,
    });
    await adminPortal.load(view);
  }

  function showDialog(title, description) {
    const dialog = document.createElement('dialog');
    dialog.className = 'campus-dialog';
    dialog.setAttribute('aria-labelledby', 'dialog-heading');
    dialog.innerHTML = `<div class="form-card">
      <div class="dialog-heading"><h2 id="dialog-heading">${escapeHtml(title)}</h2>
        <button type="button" class="icon-button" data-action="close-dialog" aria-label="Close">${navIcon('close')}</button>
      </div><p class="dialog-copy">${escapeHtml(description)}</p><form></form></div>`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
    return dialog;
  }

  function aboutDialog() {
    const dialog = showDialog('About Smart Campus', 'One place to follow your classes and find out what’s happening on campus.');
    dialog.classList.add('about-dialog');
    dialog.querySelector('form').outerHTML = `<div class="about-content">
      <div class="about-art" aria-hidden="true"></div>
      <section>${navIcon('cap')}<div><h3>For students</h3>
        <p>Check your timetable and attendance, submit assignments, read announcements and register for events.</p></div></section>
      <section>${navIcon('students')}<div><h3>For administrators</h3>
        <p>Manage student accounts, record attendance and publish coursework. Events and notices reach the whole campus.</p></div></section>
      <p class="about-help">Need access or a password reset? Contact your campus administrator with your student ID.</p>
    </div>`;
  }

  function passwordDialog() {
    if (document.querySelector('.menu-open')) toggleMenu();
    const dialog = showDialog('Change password', 'Use 8–12 characters with uppercase and lowercase letters, a number, and a special character. No spaces.');
    const form = dialog.querySelector('form');
    form.dataset.form = 'password-change';
    form.innerHTML = `<label class="field">Current password<input class="input" type="password" autocomplete="current-password" name="currentPassword" required></label>
      <label class="field">New password<input class="input" type="password" autocomplete="new-password" name="newPassword" minlength="8" maxlength="12" required></label>
      <label class="field">Confirm password<input class="input" type="password" autocomplete="new-password" name="confirmation" minlength="8" maxlength="12" required></label>
      <p class="dialog-copy">Changing your password signs you out on all devices.</p>
      <p role="alert" class="app-message error" hidden></p>
      <button class="btn btn-primary" type="submit">Change password</button>`;
    form.querySelector('input').focus();
  }

  // Keep the shell mounted. A response from an earlier page cannot replace the latest one.
  async function navigate(href, push) {
    const isAdmin = currentUser?.role === 'admin';
    const route = (isAdmin ? adminNav : navItems).find(([, , path]) => path === href);
    if (!route) { window.location.reload(); return; }
    const version = ++viewVersion;
    if (push) window.history.pushState(null, '', href);
    document.querySelector('.campus-dialog')?.close();
    if (document.querySelector('.menu-open')) toggleMenu();
    window.SmartCampusFlowField?.unmount();
    page = isAdmin ? 'admin' : route[0];
    document.body.dataset.page = page;
    document.title = route[1] + ' | Smart Campus';
    document.querySelector('.page-title').textContent = isAdmin ? 'Admin portal' : page === 'dashboard' ? 'Student dashboard' : 'Student portal';
    for (const link of document.querySelectorAll('.nav-link[href]')) {
      const active = link.getAttribute('href') === href;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    document.querySelector('#app-message').hidden = true;
    content().innerHTML = '<div class="page-loading" role="status">Loading ' + escapeHtml(route[1].toLowerCase()) + '…</div>';
    window.scrollTo(0,0);
    try {
      if (isAdmin) await loadAdminDashboard();
      else await loadStudentPage();
      if (version === viewVersion) content().focus({ preventScroll: true });
    } catch (error) {
      if (version !== viewVersion) return;
      if (/authentication required/i.test(error.message)) return window.location.replace('/login.html');
      content().innerHTML = `<div class="page-heading"><h1>Could not load this page</h1><p>${escapeHtml(error.message)}</p><a class="btn btn-secondary" href="${href}">Try again</a></div>`;
    }
  }

  window.addEventListener('popstate', () => {
    if (currentUser) void navigate(window.location.pathname, false);
  });

  function formValue(form, name) {
    return form.elements.namedItem(name);
  }

  function formData(form, names) {
    return Object.fromEntries(names.map((name) => [name, formValue(form, name).value]));
  }

  async function submitLogin(form) {
    const identity = form.elements.namedItem('identity')?.value.trim();
    const password = form.elements.namedItem('password')?.value;
    const error = document.querySelector('#login-error');
    const button = form.querySelector('button[type="submit"]');
    if (!identity || !password) {
      const field = form.elements.namedItem(!identity ? 'identity' : 'password');
      field.focus();
      error.textContent = !identity ? 'Enter your student ID or email.' : 'Enter your password.';
      error.hidden = false;
      return;
    }

    button.disabled = true;
    button.textContent = 'Signing in…';
    button.setAttribute('aria-busy', 'true');
    error.textContent = '';
    error.hidden = true;
    try {
      const user = await request('/auth/login', { method: 'POST', body: JSON.stringify({ identity, password }) });
      error.textContent = 'Sign in successful. Redirecting…';
      error.className = 'app-message success';
      error.hidden = false;
      button.textContent = 'Signed in';
      await openSignedInPortal(user);
    } catch (failure) {
      const message = failure.name === 'TypeError'
        ? 'Unable to reach the campus server. Check your connection and try again.'
        : failure.message;
      error.textContent = failure.requestId ? `${message} (Request ID: ${failure.requestId})` : message;
      error.className = 'app-message error';
      error.hidden = false;
      button.disabled = false;
      button.textContent = 'Sign in';
      button.setAttribute('aria-busy', 'false');
    }
  }

  async function openSignedInPortal(user) {
    currentUser = user;
    page = user.role === 'admin' ? 'admin' : 'dashboard';
    const destination = page === 'admin' ? '/admin.html' : '/index.html';
    try {
      window.history.replaceState(null, '', destination);
      document.body.dataset.page = page;
      document.title = page === 'admin' ? 'Administration | Smart Campus' : 'Dashboard | Smart Campus';
      if (page === 'dashboard' && !user.student) {
        throw new Error('This account has no student profile. Contact your campus administrator.');
      }
      renderShell();
      if (page === 'admin') await loadAdminDashboard();
      else await loadStudentDashboard();
    } catch (failure) {
      if (/authentication required/i.test(failure.message)) {
        window.location.replace('/login.html');
        return;
      }
      const target = content() || root;
      target.innerHTML = `<div class="page-heading"><h1>We could not load this page</h1><p>${escapeHtml(failure.message)}</p><a class="btn btn-secondary" href="${destination}">Try again</a></div>`;
    }
  }

  async function handleSubmit(event) {
    const form = event.target;
    if (form.id === 'login-form') {
      event.preventDefault();
      await submitLogin(form);
      return;
    }
    if (form.id === 'profile-form') {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const payload = formData(form, ['name', 'course', 'semester', 'email', 'phone']);
      try {
        const saved = await request('/profile', { method: 'PATCH', body: JSON.stringify(payload) });
        currentUser.student = { ...currentUser.student, ...saved };
        if (page === 'profile') renderProfile(saved, 'Profile saved.');
      } catch (failure) {
        showMessage(failure.message);
      }
      return;
    }
    const type = form.dataset.form;
    if (!type) return;
    event.preventDefault();
    if (!form.reportValidity()) return;
    if (type === 'assignment-submission') {
      try {
        const assignmentId = form.dataset.assignmentId;
        const submissionText = form.elements.namedItem('submissionText')?.value || '';
        await request(`/assignments/${encodeURIComponent(assignmentId)}/submit`, {
          method: 'POST', body: JSON.stringify({ submissionText }),
        });
        const rows = await request('/assignments');
        renderAssignments(rows, '#assignment-rows', true);
        showMessage('Assignment submitted successfully.', 'success');
      } catch (failure) {
        showMessage(failure.message);
      }
      return;
    }
    const modal = form.closest?.('dialog');
    const submit = form.querySelector?.('[type="submit"]');
    if (submit?.disabled) return;
    if (submit) submit.disabled = true;
    const sourceView = viewVersion;
    try {
      if (type === 'password-change') {
        const { currentPassword, newPassword, confirmation } = formData(form, ['currentPassword','newPassword','confirmation']);
        if (newPassword !== confirmation) throw new Error('The new passwords do not match.');
        await request('/auth/password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
        window.location.replace('/login.html');
        return;
      }
      let successMessage = 'Changes saved successfully.';
      if (['student-add','student-edit','student-reset'].includes(type)) {
        successMessage = await adminPortal.saveStudent(form);
      } else if (type === 'announcement') {
        await request('/announcements', { method: 'POST', body: JSON.stringify(formData(form, ['title', 'body', 'category'])) });
      } else if (type === 'event') {
        const values = formData(form, ['title', 'description', 'eventType', 'startsAt', 'location']);
        values.startsAt = new Date(values.startsAt).toISOString();
        await request('/events', { method: 'POST', body: JSON.stringify(values) });
      } else if (type === 'assignment') {
        const values = formData(form, ['subjectCode', 'title', 'description', 'dueAt']);
        await request('/assignments', { method: 'POST', body: JSON.stringify(values) });
      } else if (type === 'timetable') {
        const values = formData(form, ['subjectCode', 'dayOfWeek', 'startTime', 'endTime', 'room', 'classType']);
        values.dayOfWeek = Number(values.dayOfWeek);
        await request('/timetable', { method: 'POST', body: JSON.stringify(values) });
      } else if (type === 'attendance') {
        const values = formData(form, ['studentNumber', 'subjectCode', 'classDate']);
        values.attended = Boolean(formValue(form, 'attended').checked);
        await request('/attendance/records', { method: 'POST', body: JSON.stringify(values) });
      }
      modal?.close();
      form.reset();
      if (sourceView !== viewVersion) return;
      showMessage(successMessage, 'success');
      if (type === 'student-reset') return;
      if (page === 'admin') {
        try { await loadAdminDashboard(); }
        catch { showMessage('Saved. Refresh this page to see the latest information.'); }
      }
    } catch (failure) {
      const error = modal?.querySelector('[role="alert"]');
      if (error && modal.open) {
        error.textContent = failure.message;
        error.hidden = false;
      } else showMessage(failure.message);
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  async function handleClick(event) {
    if (currentUser && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !event.button) {
      const anchor = event.target.closest('a[href]');
      const href = anchor?.getAttribute?.('href');
      if (href && !anchor.target && (page === 'admin' ? adminNav : navItems).some(item => item[2] === href)) {
        event.preventDefault();
        return navigate(href, true);
      }
    }
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'about') return aboutDialog();
    if (action === 'change-password') return passwordDialog();
    if (['student-add','student-edit','student-reset'].includes(action)) {
      return adminPortal.studentDialog(action, button.dataset.id);
    }
    if (action === 'close-dialog') return button.closest('dialog').close();
    if (action === 'admin-create') return adminPortal.open(button.dataset.kind);
    if (action === 'password') {
      const input = document.getElementById('login-password');
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      button.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
      button.innerHTML = navIcon(reveal ? 'hidden' : 'eye');
      return;
    }
    if (action === 'theme-toggle') {
      setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      return;
    }
    if (action === 'assignment-status-save') {
      const row = button.closest('[data-submission-row]');
      const status = row?.querySelector('select')?.value;
      if (!row || !['pending', 'in_progress', 'submitted'].includes(status)) {
        showMessage('Choose a valid assignment status before saving.');
        return;
      }
      button.disabled = true;
      try {
        await request(`/assignments/${encodeURIComponent(button.dataset.assignmentId)}/status`, {
          method: 'PUT',
          body: JSON.stringify({ studentNumber: button.dataset.studentNumber, status }),
        });
        if (adminView()[0] !== 'assignments') return;
        await loadAdminDashboard();
        showMessage('Assignment status saved successfully.', 'success');
      } catch (failure) {
        button.disabled = false;
        showMessage(failure.message);
      }
    } else if (action === 'dashboard-refresh') {
      button.disabled = true;
      button.textContent = 'Refreshing…';
      try {
        await loadStudentDashboard();
      } catch (failure) {
        button.disabled = false;
        button.textContent = 'Refresh overview';
        showMessage(failure.message);
      }
      return;
    }
    if (action === 'event-registration') {
      const registered = button.dataset.registered === 'true';
      try {
        const result = await request(`/events/${encodeURIComponent(button.dataset.id)}/registration`, { method: registered ? 'DELETE' : 'POST' });
        const events = (await request('/events')).map((item) => item.id === Number(button.dataset.id)
          ? { ...item, registered: result.registered }
          : item);
        renderEvents(events);
        if (page === 'dashboard' && dashboardData) {
          dashboardData.events = events;
          renderDashboard(dashboardData);
        }
      } catch (failure) {
        showMessage(failure.message);
      }
    } else if (action === 'announcement-read') {
      const isRead = button.dataset.read === 'true';
      try {
        await request(`/announcements/${encodeURIComponent(button.dataset.id)}/read`, { method: isRead ? 'DELETE' : 'PUT' });
        const announcements = await request('/announcements');
        renderAnnouncements(announcements);
        if (page === 'dashboard' && dashboardData) {
          dashboardData.announcements = announcements;
          renderDashboard(dashboardData);
        }
      } catch (failure) {
        showMessage(failure.message);
      }
    } else if (action === 'logout') {
      try {
        await request('/auth/logout', { method: 'POST' });
        window.location.replace('/login.html');
      } catch (failure) {
        showMessage(failure.message);
      }
    } else if (action === 'menu') {
      toggleMenu();
    }
  }

  function toggleMenu() {
    const open = document.querySelector('.app-shell').classList.toggle('menu-open');
    const trigger = document.querySelector('[aria-controls="sidebar"]');
    trigger.setAttribute('aria-expanded', String(open));
    document.querySelector('.main').inert = open;
    (open ? document.querySelector('.sidebar .mobile-menu') : trigger).focus();
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.querySelector('.menu-open')) toggleMenu();
  });
  window.matchMedia('(max-width: 860px)').addEventListener('change', () => {
    if (document.querySelector('.menu-open')) toggleMenu();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === 'smart-campus.theme') {
      document.documentElement.dataset.theme = event.newValue === 'dark' ? 'dark' : 'light';
      updateThemeButtons();
    }
  });

  function handleChange(event) {
    const setting = event.target.dataset.setting;
    if (setting) {
      try { localStorage.setItem(`smart-campus.${setting}`, String(event.target.checked)); } catch { /* Tab only. */ }
      applySetting(setting, event.target.checked);
    }
  }

  function handleSearch(event) {
    if (page === 'admin') adminPortal?.filter(event.target);
  }

  function updateThemeButtons() {
    const isDark = document.documentElement.dataset.theme === 'dark';
    document.querySelectorAll('[data-action="theme-toggle"]').forEach((button) => {
      const label = isDark ? 'Light theme' : 'Dark theme';
      button.setAttribute('aria-label', `Switch to ${label.toLowerCase()}`);
      button.innerHTML = `${navIcon(isDark ? 'events' : 'moon')}<span>${label}</span>`;
    });
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('smart-campus.theme', theme);
    } catch {
      // The theme remains active for this page when storage is unavailable.
    }
    updateThemeButtons();
  }

  document.addEventListener('submit', handleSubmit);
  document.addEventListener('click', handleClick);
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handleSearch);

  if (page === 'login') {
    renderLogin();
    return;
  }

  async function initialize() {
    try {
      if (page === 'dashboard') {
        const result = await request('/dashboard');
        currentUser = result.user;
        initialDashboard = result.overview;
      } else {
        currentUser = await request('/auth/me');
      }
      const isAdmin = currentUser.role === 'admin';
      if (page === 'admin' && !isAdmin) {
        window.location.replace('/index.html');
        return;
      }
      if (page !== 'admin' && isAdmin) {
        window.location.replace('/admin.html');
        return;
      }
      if (!isAdmin && !currentUser.student) {
        throw new Error('This account has no student profile. Contact your campus administrator.');
      }
      renderShell();
      if (isAdmin) await loadAdminDashboard();
      else await loadStudentPage();
    } catch (failure) {
      if (/authentication required/i.test(failure.message)) {
        window.location.replace('/login.html');
        return;
      }
      const target = content() || root;
      target.innerHTML = `<div class="page-heading"><h1>We could not load this page</h1><p>${escapeHtml(failure.message)}</p><a class="btn btn-secondary" href="/index.html">Try again</a></div>`;
    }
  }

  root.innerHTML = '<p role="status" class="loading-state">Loading your campus information…</p>';
  void initialize();
}());
