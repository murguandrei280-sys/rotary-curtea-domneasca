const TABS = {
  acasa: { render: renderHome },
  calendar: { render: renderCalendar },
  alumni: { render: renderAlumni },
  cont: { render: renderCont }
};
const state = { tab: 'acasa', filter: 'toate', query: '', aq: '', domain: 'Toți', mq: '', dirRole: 'alumni', rsvpEvent: null };
const screen = document.getElementById('screen');
const MONTHS = ['Ian', 'Feb', 'Mar', 'Apr', 'Mai', 'Iun', 'Iul', 'Aug', 'Sep', 'Oct', 'Noi', 'Dec'];

// Date încărcate din Supabase în loadData().
let currentUser = null, events = [], announcements = [], alumni = [], pending = [], names = {}, members = [];
let recovery = RECOVERY_URL, pushOn = false;
let editId = null; // id-ul evenimentului editat în Panou Admin
let showPastEvents = false, showOldNews = false, showAllMembers = false;
let editAnId = null; // id-ul anunțului editat în Panou Admin
const expandedNews = new Set(); // anunțuri extinse cu „Mai mult”
let view = 'loading'; // loading | auth | reset | pending | rejected | app
let authMode = 'login', authMsg = '';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const forMe = item => (item.target_roles || []).includes(currentUser.role);
const fmtTime = d => d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', hour12: false });
const visible = e => currentUser.is_admin || forMe(e);
const isActiveNews = a => a.is_pinned || Date.now() - new Date(a.created_at) <= 14 * 864e5;
const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const ROLE_LABEL = { membru: 'Membri', alumni: 'Alumni', bursier: 'Bursieri' };

function matches(q, ...fields) {
  return fields.join(' ').toLowerCase().includes(q);
}

function renderHome() {
  const q = state.query.trim().toLowerCase();
  const now = new Date();
  const evs = events
    .filter(e => visible(e) && new Date(e.starts_at) >= now && matches(q, e.title, e.description, e.location))
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  const news = announcements
    .filter(a => visible(a) && isActiveNews(a) && matches(q, a.title, a.body))
    .sort((a, b) => b.is_pinned - a.is_pinned || new Date(b.created_at) - new Date(a.created_at));
  const showEv = state.filter !== 'anunturi', showAn = state.filter !== 'evenimente';

  const chips = [['toate', 'Toate'], ['evenimente', 'Evenimente'], ['anunturi', 'Anunțuri']]
    .map(([k, l]) => `<button class="chip ${state.filter === k ? 'active' : ''}" data-filter="${k}">${l}</button>`).join('');

  let html = `
    <div class="top">
      <div><small>Bună,</small><strong>${esc(currentUser.first_name)}</strong></div>
      <button class="bell" data-notif aria-label="Notificări"><i data-lucide="bell"></i>${unread().length ? `<span class="bell-badge">${unread().length}</span>` : ''}</button>
    </div>
    <label class="search"><i data-lucide="search"></i>
      <input id="q" type="search" placeholder="Caută evenimente, anunțuri..." value="${esc(state.query)}"></label>
    <div class="chips">${chips}</div>`;

  if (showEv && evs.length) {
    html += heroCard(evs[0]) + (evs.length > 1 ? `<h2>Următoarele</h2>` : '') + evs.slice(1, 5).map(eventRow).join('');
  }
  if (showAn && news.length) html += `<h2>Anunțuri</h2>` + news.map(announcementRow).join('');
  if (!(showEv && evs.length) && !(showAn && news.length)) html += `<p class="muted empty">Niciun rezultat.</p>`;
  return html;
}

function heroCard(e) {
  const d = new Date(e.starts_at);
  return `
    <section class="hero">
      <div class="hero-head" data-event="${e.id}">
        <div class="notch"><div class="date-badge"><b>${d.getDate()}</b><span>${MONTHS[d.getMonth()]}</span></div></div>
        <div><p>Cel mai apropiat eveniment</p><h3>${esc(e.title)}</h3><p>${fmtTime(d)} · ${esc(e.location)}</p></div>
      </div>
      ${e.image_url ? `<img src="${esc(e.image_url)}" alt="">` : ''}
      <div class="rsvp-bar"><span>${e.rsvp_count} ${e.rsvp_count === 1 ? 'participant' : 'participanți'}</span>
        <button class="btn-go ${e.user_going ? 'going' : ''}" data-rsvp="${e.id}">${e.user_going ? 'Participi ✓' : 'Particip'}</button></div>
    </section>`;
}

function eventRow(e) {
  const d = new Date(e.starts_at);
  const who = e.target_roles.length === 3 ? 'Toți' : e.target_roles.map(r => ROLE_LABEL[r]).join(' & ');
  return `<div class="card" data-event="${e.id}"><div><h4>${esc(e.title)}</h4>
    <p>${who} · ${d.getDate()} ${MONTHS[d.getMonth()]}, ${fmtTime(d)}</p></div>
    <i data-lucide="arrow-up-right"></i></div>`;
}

function announcementRow(a) {
  const long = a.body.length > 140 || a.body.split('\n').length > 3, open = expandedNews.has(a.id);
  return `<div class="card news-card"><div class="news-head"><h4>${esc(a.title)}</h4>
    ${a.is_pinned ? '<span class="pinned"><i class="pin" data-lucide="pin"></i>Fixat</span>' : ''}</div>
    <p class="news-body${long && !open ? ' clamped' : ''}">${esc(a.body)}</p>
    ${long ? `<button class="news-more" data-expand="${a.id}">${open ? 'Mai puțin' : 'Mai mult'}</button>` : ''}</div>`;
}

const MONTHS_FULL = ['Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie', 'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie'];
const ROLE_COLOR = { membru: '#17458F', bursier: '#F5A623', alumni: '#9A5B06' };

const cal = {};
// Implicit: luna și ziua următorului eveniment vizibil (sau azi, dacă nu există).
function initCal() {
  const first = events.filter(e => visible(e) && new Date(e.starts_at) >= new Date())
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))[0];
  const d = first ? new Date(first.starts_at) : new Date();
  Object.assign(cal, { y: d.getFullYear(), m: d.getMonth(), sel: dayKey(d) });
}

function renderCalendar() {
  const byDay = {};
  events.filter(visible).forEach(e => (byDay[dayKey(new Date(e.starts_at))] ||= []).push(e));
  const todayKey = dayKey(new Date());
  const lead = (new Date(cal.y, cal.m, 1).getDay() + 6) % 7; // luni = 0
  const days = new Date(cal.y, cal.m + 1, 0).getDate();
  let cells = '<span></span>'.repeat(lead);
  for (let n = 1; n <= days; n++) {
    const k = `${cal.y}-${cal.m}-${n}`, evs = byDay[k] || [];
    const roles = ['membru', 'bursier', 'alumni'].filter(r => evs.some(e => e.target_roles.includes(r)));
    const dots = roles.map(r => `<i style="background:${ROLE_COLOR[r]}"></i>`).join('');
    cells += `<button class="day ${k === todayKey ? 'today' : ''} ${k === cal.sel ? 'sel' : ''}" ${evs.length ? `data-day="${k}"` : 'disabled'}><span class="day-num">${n}</span><span class="dots">${dots}</span></button>`;
  }
  const legend = Object.entries(ROLE_LABEL).map(([r, l]) => `<span><i style="background:${ROLE_COLOR[r]}"></i>${l}</span>`).join('');
  const sel = (byDay[cal.sel] || []).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  return `
    <h1>Calendar</h1>
    <section class="cal">
      <div class="cal-head">
        <button data-month="-1" aria-label="Luna anterioară"><i data-lucide="chevron-left"></i></button>
        <strong>${MONTHS_FULL[cal.m]} ${cal.y}</strong>
        <button data-month="1" aria-label="Luna următoare"><i data-lucide="chevron-right"></i></button>
      </div>
      <div class="cal-grid">${['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'].map(d => `<small>${d}</small>`).join('')}${cells}</div>
      <div class="legend">${legend}</div>
    </section>
    ${sel.map(eventDetail).join('') || '<p class="muted empty">Alege o zi marcată pentru detalii.</p>'}`;
}

const adminBtns = e => !currentUser.is_admin ? '' : `<div class="row2 adm">
  <button class="btn-secondary" data-edit="${e.id}">Editează</button><button class="btn-rej" data-del="${e.id}">Șterge</button></div>`;

function eventDetail(e) {
  const d = new Date(e.starts_at);
  return `
    <div class="detail">
      <h4>${esc(e.title)}</h4>
      <p>${d.getDate()} ${MONTHS[d.getMonth()]} · ${fmtTime(d)} · <a class="loc-link" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(e.location ?? '')}" target="_blank" rel="noopener">${esc(e.location)} ↗</a></p>
      <p class="desc">${esc(e.description)}</p>
      <p>Destinat: ${e.target_roles.map(r => ROLE_LABEL[r]).join(', ')}</p>
      <p class="count"><b>${e.rsvp_count} ${e.rsvp_count === 1 ? 'participant' : 'participanți'}</b></p>
      ${currentUser.is_admin && e.rsvp_count ? `<p>Vin: ${esc(e.event_rsvps.slice(0, 3).map(r => names[r.user_id] || 'Necunoscut').join(', '))}${e.rsvp_count > 3 ? ` și încă ${e.rsvp_count - 3}` : ''}</p>`
        + (e.rsvp_count > 3 ? `<button class="news-more" data-rsvplist="${e.id}">Afișează toți participanții</button>` : '') : ''}
      <button class="btn-primary ${e.user_going ? 'going' : ''}" data-rsvp="${e.id}">${e.user_going ? 'Participi ✓' : 'Particip la eveniment'}</button>
      <div class="row2">
        <a class="btn-secondary" href="${gcalUrl(e)}" target="_blank" rel="noopener">Google Calendar</a>
        <button class="btn-secondary" data-ics="${e.id}">Apple / Outlook</button>
      </div>
      ${adminBtns(e)}
    </div>`;
}

const icsDate = d => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

function gcalUrl(e) {
  const start = new Date(e.starts_at);
  const p = new URLSearchParams({ action: 'TEMPLATE', text: e.title ?? '', details: e.description ?? '', location: e.location ?? '',
    dates: `${icsDate(start)}/${icsDate(new Date(start.getTime() + 2 * 3600e3))}` });
  return esc(`https://calendar.google.com/calendar/render?${p}`.replace(/%2F/g, '/')); // "/" în dates trebuie să rămână literal
}

function downloadIcs(e) {
  const f = icsDate;
  const alarm = trig => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Eveniment Rotary', `TRIGGER:${trig}`, 'END:VALARM'];
  const t = s => String(s ?? '').replace(/[\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const start = new Date(e.starts_at);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rotary Iasi Curtea Domneasca//RO', 'BEGIN:VEVENT',
    `UID:${e.id}@rotary-iasi-curtea-domneasca`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`,
    `DTEND:${f(new Date(start.getTime() + 2 * 3600e3))}`, // shortcut: durată fixă 2h, până avem ends_at
    `SUMMARY:${t(e.title)}`, `DESCRIPTION:${t(e.description)}`, `LOCATION:${t(e.location)}`,
    ...alarm('-P1D'), ...alarm('-PT1H'), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = `${e.id}.ics`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const AVATAR_COLORS = ['#17458F', '#1E5BB8', '#15803D', '#9A5B06', '#7C3AED', '#BE185D'];

function renderAlumni() {
  const q = state.aq.trim().toLowerCase();
  const cat = alumni.filter(a => a.role === state.dirRole);
  const domains = ['Toți', ...new Set(cat.map(a => a.domain).filter(Boolean))];
  const list = cat.filter(a =>
    (state.domain === 'Toți' || a.domain === state.domain) &&
    matches(q, a.first_name, a.last_name, a.domain, a.profession, a.current_faculty, a.graduated_faculty));
  return `
    <h1>Director</h1><p class="muted" style="margin-top:4px">Rotary Iași Curtea Domnească</p>
    <div class="chips" style="margin-top:16px">${[['alumni', 'Alumni'], ['bursier', 'Bursieri'], ['membru', 'Membri']]
      .map(([k, l]) => `<button class="chip ${state.dirRole === k ? 'active' : ''}" data-dir="${k}">${l}</button>`).join('')}</div>
    <label class="search"><i data-lucide="search"></i>
      <input id="aq" type="search" placeholder="Caută nume, domeniu, profesie..." value="${esc(state.aq)}"></label>
    <div class="chips">${domains.map(d => `<button class="chip ${state.domain === d ? 'active' : ''}" data-domain="${esc(d)}">${esc(d)}</button>`).join('')}</div>
    <div style="margin-top:16px">${list.length ? list.map(alumniCard).join('') : '<p class="muted empty">Niciun rezultat.</p>'}</div>`;
}

function alumniCard(a, i) {
  const fn = a.first_name || '', ln = a.last_name || '';
  const name = `${fn} ${ln}`.trim();
  const color = AVATAR_COLORS[(fn.length + ln.length) % AVATAR_COLORS.length];
  const msg = encodeURIComponent(`Bună ${fn}, te contactez din aplicația Rotary Iași Curtea Domnească.`);
  const waPhone = raw => { const d = raw.replace(/\D/g, '').replace(/^00/, ''); return /^0\d{9}$/.test(d) ? '4' + d : d; };
  const wa = a.show_phone && a.phone
    ? `<a class="btn-wa" href="https://wa.me/${waPhone(a.phone)}?text=${msg}" target="_blank" rel="noopener">Scrie pe WhatsApp</a>` : '';
  return `
    <div class="alumni-card">
      <div class="alumni-head">
        <div class="avatar" style="background:${color}">${esc(fn[0] || '') + esc(ln[0] || '')}</div>
        <div class="alumni-info">
          <div class="alumni-name"><h4>${esc(name)}</h4><span class="badge-alumni">${ROLE_ONE[a.role] || ''}</span></div>
          ${[[a.domain, a.current_faculty, a.graduated_faculty], [a.profession]].map(p => p.filter(Boolean).map(esc).join(' · '))
            .filter(Boolean).map(l => `<p>${l}</p>`).join('')}
          ${a.email ? `<a class="mail" href="mailto:${esc(a.email)}">${esc(a.email)}</a>` : ''}
        </div>
      </div>${wa}
    </div>`;
}

// ---- Cont ----
const ROLE_ONE = { membru: 'Membru', alumni: 'Alumni', bursier: 'Bursier' };
const PROFILE_FIELDS = ['first_name', 'last_name', 'phone', 'domain', 'profession', 'current_faculty', 'graduated_faculty'];
let flash = '';

const field = (name, label, type = 'text') =>
  `<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${esc(currentUser[name] ?? '')}" ${name.endsWith('_name') ? 'required' : ''}></label>`;
const pad = (n, sel) => Array.from({ length: n }, (_, i) => { const v = String(i).padStart(2, '0'); return `<option ${v === sel ? 'selected' : ''}>${v}</option>`; }).join('');
const audience = (roles = Object.keys(ROLE_LABEL)) => `<div class="aud">${Object.entries(ROLE_LABEL).map(([r, l]) =>
  `<label><input type="checkbox" name="aud" value="${r}" ${roles.includes(r) ? 'checked' : ''}> ${l}</label>`).join('')}</div>`;
const p2 = n => String(n).padStart(2, '0');

// ---- Push ----
const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const urlBase64ToUint8Array = b64 => {
  const raw = atob((b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};
const pushSub = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();

async function refreshPush() {
  if (!pushSupported) return;
  const on = !!(await pushSub());
  if (on !== pushOn) { pushOn = on; if (view === 'app') render(); }
}

async function enablePush() {
  try {
    if (await Notification.requestPermission() !== 'granted') return alert('Notificările sunt blocate în setările browserului.');
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription()
      || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
    const { endpoint, keys } = sub.toJSON();
    const { error } = await sb.from('push_subscriptions')
      .upsert({ user_id: currentUser.id, endpoint, p256dh: keys.p256dh, auth: keys.auth }, { onConflict: 'user_id,endpoint' });
    if (error) throw error;
    pushOn = true;
  } catch (e) { alert('Nu s-au putut activa notificările: ' + e.message); }
  render();
}

async function dropPush() {
  const sub = pushSupported && await pushSub();
  if (!sub) return;
  await sb.from('push_subscriptions').delete().eq('user_id', currentUser.id).eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

const sendPush = body => sb.functions.invoke('send-push', { body })
  .then(r => r.error && console.warn('send-push:', r.error), e => console.warn('send-push:', e));

const pushBtn = () => pushSupported
  ? `<button class="btn-secondary" data-push>${pushOn ? 'Notificări pe telefon active ✓ (Dezactivează)' : 'Activează notificările pe telefon'}</button>`
  : /iphone|ipad|ipod/i.test(navigator.userAgent) ? '<p class="muted push-help">Pe iPhone, adaugă aplicația pe ecranul principal (Share → Add to Home Screen) pentru notificări.</p>' : '';

// ---- Notificări ----
const READ_KEY = 'rotary-read-notifs';
const readSet = () => new Set(JSON.parse(localStorage.getItem(READ_KEY) || '[]'));
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

function notifs() {
  const now = new Date(), out = [];
  events.filter(visible).forEach(e => {
    const start = new Date(e.starts_at), days = Math.round((startOfDay(start) - startOfDay(now)) / 864e5);
    if (start >= now && e.created_at && now -new Date(e.created_at) < 7 * 864e5) out.push({ id: 'new:' + e.id, e, label: 'Eveniment nou', t: new Date(e.created_at) });
    if (start >= now && days <= 3) out.push({ id: 'soon:' + e.id, e, t: start,
      label: 'În curând · ' + (days === 0 ? 'Azi' : days === 1 ? 'Mâine' : `În ${days} zile`) });
  });
  return out.sort((a, b) => b.t - a.t);
}
const unread = () => { const r = readSet(); return notifs().filter(n => !r.has(n.id)); };
const markRead = ids => localStorage.setItem(READ_KEY, JSON.stringify([...new Set([...readSet(), ...ids])]));

function renderNotifs() {
  const r = readSet(), list = notifs();
  return `<div class="overlay" data-close><div class="sheet">
    <div class="sheet-head"><h3>Notificări</h3><button data-close aria-label="Închide"><i data-lucide="x"></i></button></div>
    ${pushBtn()}
    ${list.length ? `<button class="btn-secondary" data-readall>Marchează toate ca citite</button>` : ''}
    ${list.map(n => `<div class="card ${r.has(n.id) ? 'read' : ''}" data-nitem="${n.id}"><div><h4>${esc(n.e.title)}</h4>
      <p>${n.label} · ${n.e.starts_at ? new Date(n.e.starts_at).getDate() + ' ' + MONTHS[new Date(n.e.starts_at).getMonth()] : ''}</p></div>
      ${r.has(n.id) ? '' : '<i class="dot"></i>'}</div>`).join('') || '<p class="muted empty">Nicio notificare.</p>'}
  </div></div>`;
}

function renderRsvpList() {
  const ev = events.find(x => x.id === state.rsvpEvent);
  if (!ev) return '';
  const role = id => ROLE_ONE[members.find(m => m.id === id)?.role];
  const list = ev.event_rsvps.map(r => ({ n: names[r.user_id] || 'Necunoscut', role: role(r.user_id) }))
    .sort((a, b) => a.n.localeCompare(b.n, 'ro'));
  return `<div class="overlay" data-close><div class="sheet">
    <div class="sheet-head"><h3>Participanți (${ev.rsvp_count})</h3><button data-close aria-label="Închide"><i data-lucide="x"></i></button></div>
    ${list.map(p => `<div class="card"><h4>${esc(p.n)}</h4>${p.role ? `<span class="badge-alumni">${p.role}</span>` : ''}</div>`).join('')}
  </div></div>`;
}

function renderCont() {
  const u = currentUser, msg = flash; flash = '';
  const ok = k => msg === k ? '<p class="ok">Salvat ✓</p>' : '';
  const ed = events.find(e => e.id === editId), eds = ed && new Date(ed.starts_at);
  const an = announcements.find(a => a.id === editAnId);
  const v = (k, d = '') => esc(ed ? ed[k] ?? '' : d);
  const nowD = new Date(), byStart = (a, b) => new Date(a.starts_at) - new Date(b.starts_at);
  const pastN = events.filter(e => new Date(e.starts_at) < nowD).length;
  const adminEvs = [...events].filter(e => showPastEvents || new Date(e.starts_at) >= nowD).sort(byStart);
  const oldN = announcements.filter(a => !isActiveNews(a)).length;
  const adminNews = announcements.filter(a => showOldNews || isActiveNews(a));
  const mqv = state.mq.trim().toLowerCase();
  const mem = members.filter(m => matches(mqv, m.first_name, m.last_name, m.email));
  const memShown = mqv || showAllMembers ? mem : mem.slice(0, 5);
  const admin = !u.is_admin ? '' : `
    <h2>Panou Admin</h2>
    <form class="panel" data-form="event">
      <h4>${ed ? 'Editează evenimentul' : 'Adaugă eveniment nou'}</h4>
      <label class="field"><span>Titlu</span><input name="title" value="${v('title')}" required></label>
      <label class="field"><span>Data</span><input name="date" type="date" value="${ed ? `${eds.getFullYear()}-${p2(eds.getMonth() + 1)}-${p2(eds.getDate())}` : ''}" required></label>
      <div class="row2"><label class="field"><span>Ora</span><select name="hour">${pad(24, ed && p2(eds.getHours()))}</select></label>
        <label class="field"><span>Minute</span><select name="minute">${pad(60, ed && p2(eds.getMinutes()))}</select></label></div>
      <label class="field"><span>Locație</span><input name="location" value="${v('location')}" required></label>
      <label class="field"><span>Descriere</span><textarea name="description" rows="3">${v('description')}</textarea></label>
      <span class="lbl">Audiență</span>${audience(ed?.target_roles)}
      <button class="btn-primary">${ed ? 'Salvează modificările' : 'Adaugă evenimentul'}</button>
      ${ed ? '<button type="button" class="btn-secondary" data-canceledit>Renunță</button>' : ''}${ok('event')}
    </form>
    <div class="panel"><h4>Evenimente</h4>
      ${adminEvs.map(e => `<div class="pend"><div><b>${esc(e.title)}</b>
        <p>${new Date(e.starts_at).toLocaleDateString('ro-RO')}</p></div>
        <button class="btn-go" data-edit="${e.id}">Editează</button><button class="btn-rej" data-del="${e.id}">Șterge</button></div>`).join('') || '<p class="muted">Niciun eveniment.</p>'}
      ${pastN ? `<button class="link-btn" data-toggle="past">${showPastEvents ? 'Ascunde evenimentele trecute' : `Arată evenimentele trecute (${pastN})`}</button>` : ''}
    </div>
    <form class="panel" data-form="news">
      <h4>${an ? 'Editează anunțul' : 'Adaugă anunț nou'}</h4>
      <label class="field"><span>Titlu</span><input name="title" value="${esc(an?.title ?? '')}" required></label>
      <label class="field"><span>Mesaj</span><textarea name="body" rows="3" required>${esc(an?.body ?? '')}</textarea></label>
      <span class="lbl">Audiență</span>${audience(an?.target_roles)}
      ${an ? '' : '<label class="switch"><span>Trimite notificare pe telefon</span><input type="checkbox" name="push"></label>'}
      <button class="btn-primary">${an ? 'Salvează modificările' : 'Publică anunțul'}</button>
      ${an ? '<button type="button" class="btn-secondary" data-canceleditan>Renunță</button>' : ''}${ok('news')}
    </form>
    <div class="panel"><h4>Anunțuri</h4>
      ${[...adminNews].sort((a, b) => b.is_pinned - a.is_pinned || new Date(b.created_at) - new Date(a.created_at)).map(a => `<div class="pend"><div><b>${esc(a.title)}</b>
        ${a.is_pinned ? '<p>Fixat</p>' : ''}</div>
        <button class="btn-go" data-editan="${a.id}">Editează</button><button class="btn-go" data-pin="${a.id}">${a.is_pinned ? 'Anulează fixarea' : 'Fixează'}</button><button class="btn-rej" data-delan="${a.id}">Șterge</button></div>`).join('') || '<p class="muted">Niciun anunț.</p>'}
      ${oldN ? `<button class="link-btn" data-toggle="old">${showOldNews ? 'Ascunde arhiva' : `Arată arhiva (${oldN})`}</button>` : ''}
    </div>
    <div class="panel"><h4>Conturi în așteptarea aprobării</h4>
      ${pending.map(p => `<div class="pend"><div><b>${esc(`${p.first_name || ''} ${p.last_name || ''}`.trim())}</b>
        <p>${esc(p.email)}</p><p>${esc([ROLE_ONE[p.role], p.profession, p.graduated_faculty || p.current_faculty].filter(Boolean).join(' · '))}</p></div>
        <button class="btn-go" data-pending="${p.id}" data-act="approve">Aprobă</button>
        <button class="btn-rej" data-pending="${p.id}" data-act="reject">Respinge</button></div>`).join('') || '<p class="muted">Niciun cont în așteptare.</p>'}
    </div>
    <div class="panel"><h4>Membri și roluri</h4>
      <label class="search"><i data-lucide="search"></i>
        <input id="mq" type="search" placeholder="Caută membru..." value="${esc(state.mq)}"></label>
      ${memShown.map(m => `<div class="pend"><div><b>${esc(`${m.first_name || ''} ${m.last_name || ''}`.trim())}</b>
        <p>${esc(m.email)}</p></div>
        <select data-role="${m.id}" aria-label="Rol">${Object.entries(ROLE_ONE).map(([k, l]) => `<option value="${k}" ${m.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button class="btn-go ${m.is_admin ? 'going' : ''}" data-admin="${m.id}" ${m.id === currentUser.id ? 'disabled' : ''}>${m.is_admin ? 'Admin ✓' : 'Fă Admin'}</button></div>`).join('') || '<p class="muted">Niciun membru.</p>'}
      ${!mqv && mem.length > 5 ? `<button class="link-btn" data-toggle="members">${showAllMembers ? 'Restrânge lista' : `Arată toți (${mem.length})`}</button>` : ''}
    </div>`;
  return `
    <h1>Cont</h1>
    <section class="profile">
      <div class="avatar big">${esc(((u.first_name || '')[0] || '') + ((u.last_name || '')[0] || ''))}</div>
      <div><h3>${esc((u.first_name || '') + ' ' + (u.last_name || ''))}</h3>
        <span class="badge-alumni">${ROLE_ONE[u.role]}</span>${u.is_admin ? ' <span class="badge-admin">Admin</span>' : ''}
        <p>${esc(u.email)}</p></div>
    </section>
    <form class="panel" data-form="profile">
      <h4>Datele mele</h4>
      ${field('last_name', 'Nume')}${field('first_name', 'Prenume')}${field('phone', 'Telefon', 'tel')}
      <label class="switch"><span>Afișează numărul meu de telefon în director</span>
        <input type="checkbox" name="show_phone" ${u.show_phone ? 'checked' : ''}></label>
      ${field('domain', 'Domeniu')}${field('profession', 'Profesie')}
      ${field('current_faculty', 'Facultate actuală')}${field('graduated_faculty', 'Facultate absolvită')}
      <button class="btn-primary">Salvează</button>${ok('profile')}
    </form>
    ${pushBtn()}
    ${admin}
    <button class="btn-secondary" data-signout style="margin-top:28px">Deconectează-te</button>`;
}

// ---- Autentificare ----
const AUTH_ERR = {
  'Invalid login credentials': 'Email sau parolă incorecte.',
  'Email not confirmed': 'Confirmă mai întâi adresa de email (verifică inboxul).',
  'User already registered': 'Există deja un cont cu acest email.'
};
const authErr = e => AUTH_ERR[e.message] || (/password/i.test(e.message) ? 'Parola trebuie să aibă minim 6 caractere.' : 'A apărut o eroare: ' + e.message);
const authField = (name, label, type = 'text', req = true) =>
  `<label class="field"><span>${label}</span><input name="${name}" type="${type}" ${req ? 'required' : ''}></label>`;

function renderAuth() {
  if (view === 'reset') return `
    <h1 style="text-align:center;margin-top:24px">Parolă nouă</h1>
    <form class="panel" data-form="reset">
      <label class="field"><span>Parolă nouă</span><input name="password" type="password" minlength="6" required></label>
      <label class="field"><span>Confirmă parola</span><input name="confirm" type="password" minlength="6" required></label>
      <button class="btn-primary">Salvează parola</button>
    </form>`;
  if (authMode === 'forgot') return `
    <h1 style="text-align:center;margin-top:24px">Resetare parolă</h1>
    <form class="panel" data-form="forgot">
      ${authField('email', 'Email', 'email')}
      <button class="btn-primary">Trimite linkul de resetare</button>
      ${authMsg ? `<p class="muted" style="margin-top:10px;text-align:center">${esc(authMsg)}</p>` : ''}
      <button type="button" class="link-btn" data-auth="login">Înapoi la autentificare</button>
    </form>`;
  const login = authMode === 'login';
  const toggle = [['login', 'Autentificare'], ['signup', 'Înregistrare']]
    .map(([k, l]) => `<button class="chip ${authMode === k ? 'active' : ''}" data-auth="${k}">${l}</button>`).join('');
  const signup = login ? '' : `
    <div class="row2">${authField('first_name', 'Prenume')}${authField('last_name', 'Nume')}</div>
    <label class="field"><span>Rol</span><select name="role"><option value="membru">Membru</option>
      <option value="alumni">Alumni</option><option value="bursier">Bursier</option></select></label>
    ${authField('phone', 'Telefon (opțional)', 'tel', false)}
    <label class="switch"><span>Afișează telefonul în director</span><input type="checkbox" name="show_phone"></label>
    ${authField('domain', 'Domeniu', 'text', false)}${authField('profession', 'Profesie', 'text', false)}
    ${authField('current_faculty', 'Facultate actuală', 'text', false)}${authField('graduated_faculty', 'Facultate absolvită', 'text', false)}`;
  return `
    <h1 style="text-align:center;margin-top:24px">Rotary Iași Curtea Domnească</h1>
    <div class="chips" style="justify-content:center;margin-top:20px">${toggle}</div>
    <form class="panel" data-form="${authMode}">
      ${authField('email', 'Email', 'email')}
      <label class="field"><span>Parolă</span><input name="password" type="password" minlength="6" required></label>
      ${signup}
      <button class="btn-primary">${login ? 'Intră în cont' : 'Creează cont'}</button>
      ${login ? '<button type="button" class="link-btn" data-auth="forgot">Ai uitat parola?</button>' : ''}
      ${authMsg ? `<p class="muted" style="margin-top:10px;text-align:center">${esc(authMsg)}</p>` : ''}
    </form>`;
}

function renderGate() {
  const rejected = view === 'rejected';
  return `
    <div class="panel" style="margin-top:80px;text-align:center">
      <h4>${rejected ? 'Cererea ta a fost respinsă' : 'Contul tău este în așteptarea aprobării unui administrator'}</h4>
      <p class="muted" style="margin-top:8px">${rejected ? 'Pentru detalii, te rugăm să contactezi clubul.'
        : 'Vei putea folosi aplicația imediat ce contul este aprobat.'}</p>
      ${rejected ? '' : '<button class="btn-primary" data-recheck>Verifică statusul</button>'}
      <button class="btn-secondary" data-signout>Deconectează-te</button>
    </div>`;
}

async function loadData() {
  const { data: me, error } = await sb.from('profiles').select('*').eq('id', currentUser.id).single();
  if (error) throw error;
  currentUser = me;
  if (me.status !== 'approved') { view = me.status === 'rejected' ? 'rejected' : 'pending'; return; }
  const [ev, an, al, pe, nm] = await Promise.all([
    sb.from('events').select('*, event_rsvps(user_id)'),
    sb.from('announcements').select('*'),
    sb.from('community_directory').select('*'),
    me.is_admin ? sb.from('profiles').select('*').eq('status', 'pending') : { data: [] },
    me.is_admin ? sb.from('profiles').select('id, first_name, last_name, email, role, is_admin').eq('status', 'approved') : { data: [] }
  ]);
  const bad = [ev, an, al, pe].find(r => r.error);
  if (bad) throw bad.error;
  events = ev.data.map(e => ({ ...e, rsvp_count: e.event_rsvps.length, user_going: e.event_rsvps.some(r => r.user_id === me.id) }));
  announcements = an.data; alumni = al.data; pending = pe.data;
  members = nm.data || [];
  names = Object.fromEntries(members.map(p => [p.id, `${p.first_name || ''} ${p.last_name || ''}`.trim()])); // lipsa accesului nu blochează aplicația
  view = 'app';
  initCal();
}

async function boot() {
  view = 'loading'; render();
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) view = 'auth';
    else if (recovery) view = 'reset';
    else {
      currentUser = { id: session.user.id }; await loadData();
      refreshPush().catch(() => {});
      const evId = new URLSearchParams(location.search).get('event');
      if (evId && view === 'app') { history.replaceState(null, '', location.pathname); openEvent(evId); }
    }
  } catch (e) {
    view = 'auth'; authMsg = 'Nu s-au putut încărca datele: ' + e.message;
  }
  render();
}

const signOut = async () => {
  await dropPush().catch(e => console.warn('push:', e)); pushOn = false;
  await sb.auth.signOut(); authMsg = ''; authMode = 'login';
  state.tab = 'acasa'; state.notif = false; state.rsvpEvent = null; state.query = ''; state.aq = ''; state.mq = ''; state.filter = 'toate'; state.domain = 'Toți'; state.dirRole = 'alumni';
  showPastEvents = false; showOldNews = false; showAllMembers = false; editId = null; editAnId = null; expandedNews.clear();
  boot();
};

function openEvent(id) {
  const ev = events.find(x => x.id === id); if (!ev) return;
  const d = new Date(ev.starts_at);
  Object.assign(cal, { y: d.getFullYear(), m: d.getMonth(), sel: dayKey(d) });
  state.tab = 'calendar';
  render();
}

async function toggleRsvp(id) {
  const e = events.find(x => x.id === id), going = !e.user_going, prev = e.event_rsvps;
  e.user_going = going; e.rsvp_count += going ? 1 : -1;
  e.event_rsvps = going ? [...(prev || []), { user_id: currentUser.id }] : (prev || []).filter(r => r.user_id !== currentUser.id);
  render();
  const q = sb.from('event_rsvps');
  const { error } = going ? await q.insert({ event_id: id, user_id: currentUser.id })
    : await q.delete().eq('event_id', id).eq('user_id', currentUser.id);
  if (error) { e.user_going = !going; e.rsvp_count += going ? -1 : 1; e.event_rsvps = prev; render(); alert('Nu s-a putut salva participarea.'); }
}

async function handleAuth(kind, fd) {
  const email = fd.get('email').trim(), password = fd.get('password');
  authMsg = '';
  if (kind === 'login') {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { authMsg = authErr(error); return render(); }
    return boot();
  }
  const data = Object.fromEntries(['first_name', 'last_name', 'role', 'phone', 'domain', 'profession', 'current_faculty', 'graduated_faculty']
    .map(k => [k, (fd.get(k) || '').trim() || null]));
  data.show_phone = fd.has('show_phone');
  const { data: res, error } = await sb.auth.signUp({ email, password, options: { data } });
  if (error) { authMsg = authErr(error); return render(); }
  if (res.session) return boot();
  authMode = 'login'; authMsg = 'Cont creat. Confirmă adresa de email, apoi autentifică-te.'; render();
}

document.addEventListener('submit', async ev => {
  const form = ev.target.closest('[data-form]');
  if (!form) return;
  ev.preventDefault();
  const fd = new FormData(form), kind = form.dataset.form;
  if (kind === 'login' || kind === 'signup') return handleAuth(kind, fd);
  if (kind === 'forgot') {
    const { error } = await sb.auth.resetPasswordForEmail(fd.get('email').trim(), { redirectTo: location.origin + location.pathname });
    authMsg = error ? authErr(error) : 'Ți-am trimis un email cu linkul de resetare a parolei.';
    return render();
  }
  if (kind === 'reset') {
    const password = fd.get('password');
    if (password !== fd.get('confirm')) return alert('Parolele nu coincid.');
    const { error } = await sb.auth.updateUser({ password });
    if (error) return alert(authErr(error));
    recovery = false; history.replaceState(null, '', location.pathname);
    await boot();
    return alert('Parola a fost actualizată.');
  }
  const roles = fd.getAll('aud');
  let error;
  if (kind === 'profile') {
    const upd = Object.fromEntries(PROFILE_FIELDS.map(k => [k, fd.get(k).trim() || null]));
    upd.show_phone = fd.has('show_phone');
    ({ error } = await sb.from('profiles').update(upd).eq('id', currentUser.id));
    if (!error) { Object.assign(currentUser, upd); await loadData(); }
  } else if (!roles.length) {
    return alert('Alege cel puțin o audiență.');
  } else if (kind === 'event') {
    const start = new Date(`${fd.get('date')}T${fd.get('hour')}:${fd.get('minute')}`);
    const row = { title: fd.get('title').trim(), description: fd.get('description').trim(),
      starts_at: start.toISOString(), location: fd.get('location').trim(), target_roles: roles };
    let inserted;
    if (editId) ({ error } = await sb.from('events').update(row).eq('id', editId));
    else ({ error, data: inserted } = await sb.from('events').insert({ ...row, created_by: currentUser.id }).select('id').single());
    if (!error && inserted) sendPush({ title: 'Eveniment nou: ' + row.title, body: `${start.getDate()} ${MONTHS[start.getMonth()]}, ${fmtTime(start)} · ${row.location}`, target_roles: roles, event_id: inserted.id });
    if (!error) editId = null;
    if (!error) { await loadData(); Object.assign(cal, { y: start.getFullYear(), m: start.getMonth(), sel: dayKey(start) }); }
  } else {
    const row = { title: fd.get('title').trim(), body: fd.get('body').trim(), target_roles: roles };
    ({ error } = editAnId ? await sb.from('announcements').update(row).eq('id', editAnId)
      : await sb.from('announcements').insert({ ...row, created_by: currentUser.id }));
    if (!error && !editAnId && fd.has('push')) sendPush({ title: 'Anunț: ' + row.title, body: row.body.slice(0, 140), target_roles: roles });
    if (!error) { editAnId = null; await loadData(); }
  }
  if (error) return alert('Nu s-a putut salva: ' + error.message);
  flash = kind;
  render();
});

function render() {
  document.querySelector('.nav').style.display = view === 'app' ? '' : 'none';
  if (view !== 'app') {
    screen.innerHTML = view === 'loading' ? '<p class="muted empty">Se încarcă...</p>' : view === 'auth' || view === 'reset' ? renderAuth() : renderGate();
    return;
  }
  screen.innerHTML = TABS[state.tab].render() + (state.notif ? renderNotifs() : '') + (state.rsvpEvent ? renderRsvpList() : '');
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  lucide.createIcons();
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-tab],[data-filter],[data-rsvp],[data-domain],[data-day],[data-month],[data-ics],[data-pending],[data-event],[data-notif],[data-close],[data-readall],[data-nitem],[data-edit],[data-editan],[data-canceleditan],[data-expand],[data-del],[data-canceledit],[data-pin],[data-delan],[data-auth],[data-signout],[data-recheck],[data-push],[data-admin],[data-toggle],[data-dir],[data-rsvplist]');
  if (!t) return;
  if (t.dataset.auth) { authMode = t.dataset.auth; authMsg = ''; return render(); }
  if (t.dataset.signout !== undefined) return signOut();
  if (t.dataset.recheck !== undefined) return boot();
  if (t.dataset.push !== undefined) {
    if (pushOn) { await dropPush().catch(e => alert('Eroare: ' + e.message)); pushOn = false; return render(); }
    return enablePush();
  }
  if (t.dataset.admin) {
    const m = members.find(x => x.id === t.dataset.admin);
    if (m.id === currentUser.id) return;
    const { error } = await sb.from('profiles').update({ is_admin: !m.is_admin }).eq('id', m.id);
    if (error) return alert('Nu s-a putut actualiza: ' + error.message);
    m.is_admin = !m.is_admin; return render();
  }
  if (t.dataset.toggle) {
    const k = t.dataset.toggle;
    if (k === 'past') showPastEvents = !showPastEvents; else if (k === 'old') showOldNews = !showOldNews; else showAllMembers = !showAllMembers;
    return render();
  }
  if (t.dataset.rsvplist) { state.rsvpEvent = t.dataset.rsvplist; return render(); }
  if (t.dataset.dir) { state.dirRole = t.dataset.dir; state.domain = 'Toți'; return render(); }
  if (t.dataset.rsvp) return toggleRsvp(t.dataset.rsvp);
  if (t.dataset.event) return openEvent(t.dataset.event);
  if (t.dataset.notif !== undefined) { state.notif = true; return render(); }
  if (t.dataset.close !== undefined) {
    if (ev.target.closest('.sheet') && !ev.target.closest('.sheet-head button')) return; // click în interiorul foii
    state.notif = false; state.rsvpEvent = null; return render();
  }
  if (t.dataset.readall !== undefined) { markRead(notifs().map(n => n.id)); return render(); }
  if (t.dataset.nitem) { markRead([t.dataset.nitem]); state.notif = false; return openEvent(t.dataset.nitem.split(':')[1]); }
  if (t.dataset.edit) { editId = t.dataset.edit; state.tab = 'cont'; render(); return document.querySelector('[data-form="event"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  if (t.dataset.editan) { editAnId = t.dataset.editan; state.tab = 'cont'; render(); return document.querySelector('[data-form="news"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  if (t.dataset.expand) { const id = t.dataset.expand; expandedNews.has(id) ? expandedNews.delete(id) : expandedNews.add(id); return render(); }
  if (t.dataset.canceledit !== undefined) { editId = null; return render(); }
  if (t.dataset.canceleditan !== undefined) { editAnId = null; return render(); }
  if (t.dataset.del || t.dataset.delan || t.dataset.pin) {
    const q = t.dataset.pin ? sb.from('announcements').update({ is_pinned: !announcements.find(a => a.id === t.dataset.pin).is_pinned }).eq('id', t.dataset.pin)
      : (t.dataset.del ? sb.from('events') : sb.from('announcements')).delete().eq('id', t.dataset.del || t.dataset.delan);
    if (!t.dataset.pin && !confirm(t.dataset.del ? 'Sigur ștergi acest eveniment?' : 'Sigur ștergi acest anunț?')) return;
    const { error } = await q;
    if (error) return alert('Nu s-a putut efectua acțiunea: ' + error.message);
    if (t.dataset.del === editId) editId = null;
    if (t.dataset.delan === editAnId) editAnId = null;
    await loadData();
    return render();
  }
  if (t.dataset.pending) {
    const status = t.dataset.act === 'approve' ? 'approved' : 'rejected';
    const { error } = await sb.from('profiles').update({ status }).eq('id', t.dataset.pending);
    if (error) return alert('Nu s-a putut actualiza contul: ' + error.message);
    pending = pending.filter(p => p.id !== t.dataset.pending);
    if (status === 'approved') await loadData();
    return render();
  }
  if (t.dataset.tab) state.tab = t.dataset.tab;
  if (t.dataset.domain) state.domain = t.dataset.domain;
  if (t.dataset.filter) state.filter = t.dataset.filter;
  if (t.dataset.ics) return downloadIcs(events.find(x => x.id === t.dataset.ics));
  if (t.dataset.day) cal.sel = t.dataset.day;
  if (t.dataset.month) {
    const d = new Date(cal.y, cal.m + +t.dataset.month, 1);
    cal.y = d.getFullYear(); cal.m = d.getMonth();
  }
  render();
});

document.addEventListener('change', async ev => {
  const id = ev.target.dataset.role;
  if (!id) return;
  const m = members.find(x => x.id === id), role = ev.target.value;
  const { error } = await sb.from('profiles').update({ role }).eq('id', id);
  if (error) { alert('Nu s-a putut schimba rolul: ' + error.message); return render(); }
  m.role = role;
  const d = alumni.find(x => x.id === id); if (d) d.role = role;
  if (id === currentUser.id) currentUser.role = role;
  render();
});

// Re-randăm doar la căutare, apoi readucem cursorul în câmp.
document.addEventListener('input', ev => {
  const id = ev.target.id;
  const key = { q: 'query', aq: 'aq', mq: 'mq' }[id];
  if (!key) return;
  state[key] = ev.target.value;
  const pos = ev.target.selectionStart;
  render();
  const q = document.getElementById(id); q.focus(); q.setSelectionRange(pos, pos);
});

sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') { recovery = true; view = 'reset'; render(); } });
boot();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });

