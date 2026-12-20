'use strict';

/* ==PARSER-START==
   Đọc câu tiếng Việt, tách ra: nội dung việc, ngày, giờ.
   Ví dụ: "nhắc tôi nộp bài tập lúc 7 giờ 30 tối mai" */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function parseTask(input, now = new Date(), defaultDate = null) {
  const L = '\\p{L}\\p{N}';
  const PERIOD = 'sáng|trưa|chiều|tối|đêm';
  let s = ' ' + input.normalize('NFC').trim() + ' ';
  let date = null, time = null, period = null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cut = (start, end) => { s = s.slice(0, start) + ' ' + s.slice(end); };
  const re = (src) => new RegExp(src, 'iu');
  let m;

  // 1. "sau 30 phút", "2 tiếng nữa"
  m = s.match(re(`(?<![${L}])sau\\s*(\\d{1,3})\\s*(phút|giờ|tiếng)(?![${L}])`)) ||
      s.match(re(`(?<![${L}])(\\d{1,3})\\s*(phút|giờ|tiếng)\\s*nữa(?![${L}])`));
  if (m) {
    const mins = m[2].toLowerCase() === 'phút' ? +m[1] : +m[1] * 60;
    const t = new Date(now.getTime() + mins * 60000);
    date = ymd(t); time = `${pad(t.getHours())}:${pad(t.getMinutes())}`;
    cut(m.index, m.index + m[0].length);
  }

  // 2. "tối nay", "sáng mai"
  if (!date) {
    m = s.match(re(`(?<![${L}])(${PERIOD})\\s+(nay|mai)(?![${L}])`));
    if (m) {
      period = m[1].toLowerCase();
      date = ymd(m[2].toLowerCase() === 'nay' ? today : addDays(today, 1));
      cut(m.index, m.index + m[0].length);
    }
  }

  // 3. Ngày
  if (!date) {
    const mk = (d, mo, y, rollMonth) => {
      let year = y ? (y < 100 ? 2000 + y : y) : today.getFullYear();
      let dt = new Date(year, mo - 1, d);
      if (mo < 1 || mo > 12 || d < 1 || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
      if (!y && dt < today) {
        dt = rollMonth ? new Date(today.getFullYear(), today.getMonth() + 1, d) : new Date(year + 1, mo - 1, d);
        if (dt.getDate() !== d) return null;
      }
      return dt;
    };
    let dt = null;
    m = s.match(re(`(?:(?<![${L}])ngày\\s*)?(?<![\\d/\\-])(\\d{1,2})\\s*[/\\-]\\s*(\\d{1,2})(?:\\s*[/\\-]\\s*(\\d{2,4}))?(?![\\d/\\-])`));
    if (m && (dt = mk(+m[1], +m[2], m[3] ? +m[3] : 0, false))) { date = ymd(dt); cut(m.index, m.index + m[0].length); }
    if (!date) {
      m = s.match(re(`(?<![${L}])ngày\\s*(\\d{1,2})\\s*tháng\\s*(\\d{1,2})(?:\\s*năm\\s*(\\d{4}))?(?![${L}])`));
      if (m && (dt = mk(+m[1], +m[2], m[3] ? +m[3] : 0, false))) { date = ymd(dt); cut(m.index, m.index + m[0].length); }
    }
    if (!date) {
      m = s.match(re(`(?<![${L}])ngày\\s*(\\d{1,2})(?![${L}])`));
      if (m && (dt = mk(+m[1], today.getMonth() + 1, 0, true))) { date = ymd(dt); cut(m.index, m.index + m[0].length); }
    }
    if (!date) {
      m = s.match(re(`(?<![${L}])hôm nay(?![${L}])`));
      if (m) { date = ymd(today); cut(m.index, m.index + m[0].length); }
    }
    if (!date) {
      m = s.match(re(`(?<![${L}])(?:ngày mai|mai)(?![${L}])`));
      if (m) { date = ymd(addDays(today, 1)); cut(m.index, m.index + m[0].length); }
    }
    if (!date) {
      m = s.match(re(`(?<![${L}])(?:ngày kia|ngày mốt|mốt)(?![${L}])`));
      if (m) { date = ymd(addDays(today, 2)); cut(m.index, m.index + m[0].length); }
    }
    if (!date) {
      m = s.match(re(`(?<![${L}])(?:thứ\\s*(hai|ba|tư|bốn|năm|sáu|bảy|[2-7])|chủ\\s*nhật|cn)(?![${L}])`));
      if (m) {
        const map = { hai: 1, ba: 2, tư: 3, bốn: 3, năm: 4, sáu: 5, bảy: 6, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6 };
        const dow = m[1] ? map[m[1].toLowerCase()] : 0;
        let diff = (dow - today.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        date = ymd(addDays(today, diff));
        cut(m.index, m.index + m[0].length);
      }
    }
  }

  // 4. Giờ
  if (!time) {
    m = s.match(re(`(?<![${L}:])(\\d{1,2})\\s*(?:giờ|:|h(?!\\p{L}))\\s*(?:(\\d{1,2})(?:\\s*phút)?|(rưỡi))?(?![\\d:])`));
    if (m) {
      let h = +m[1];
      const min = m[3] ? 30 : (m[2] ? +m[2] : 0);
      if (h <= 24 && min <= 59) {
        let start = m.index, end = m.index + m[0].length;
        const tail = s.slice(end).match(re(`^\\s*(${PERIOD})(?![${L}])`));
        const head = s.slice(0, start).match(re(`(?<![${L}])(${PERIOD})\\s*(?:lúc\\s*)?$`));
        if (tail) { period = tail[1].toLowerCase(); end += tail[0].length; }
        else if (head) { period = head[1].toLowerCase(); start = head.index; }
        if (period === 'sáng') { if (h === 12) h = 0; }
        else if (period === 'trưa') { if (h < 10) h += 12; }
        else if (period === 'chiều' || period === 'tối') { if (h < 12) h += 12; }
        else if (period === 'đêm') { if (h >= 6 && h < 12) h += 12; else if (h === 12) h = 0; }
        if (h >= 24) h = 0;
        time = `${pad(h)}:${pad(min)}`;
        cut(start, end);
      }
    }
  }

  // 5. Chốt ngày
  if (time && !date) {
    if (defaultDate) date = defaultDate;
    else {
      const [hh, mm] = time.split(':').map(Number);
      const at = new Date(today.getFullYear(), today.getMonth(), today.getDate(), hh, mm);
      date = ymd(at <= now ? addDays(today, 1) : today);
    }
  }
  if (!date) date = defaultDate || ymd(today);

  // 6. Làm sạch tiêu đề
  let t = s.replace(/\s+/g, ' ').trim();
  const lead = re(`^(?:nhắc(?:\\s+nhở)?(?:\\s+(?:tôi|mình|em|tớ|giúp|giùm))*(?:\\s+(?:là|rằng|việc))?|(?:hôm nay\\s+)?(?:tôi|mình)\\s+(?:cần|phải|có|muốn))(?![${L}])\\s*`);
  const lead2 = re(`^(?:vào lúc|lúc|vào|đến|là)(?![${L}])\\s*`);
  const trail = re(`\\s+(?:vào lúc|lúc|vào|trước|đến)$`);
  const edge = /^[\s,.;:\-–]+|[\s,.;:\-–]+$/g;
  for (let i = 0; i < 4; i++) t = t.replace(lead, '').replace(lead2, '').replace(trail, '').replace(edge, '');
  if (!t) t = input.trim();
  t = t.charAt(0).toLocaleUpperCase('vi') + t.slice(1);
  return { title: t, date, time, hasTime: !!time };
}
/* ==PARSER-END== */

if (typeof document === 'undefined') {
  if (typeof module !== 'undefined') module.exports = { parseTask };
} else {
  (function () {
    const $ = (s, r = document) => r.querySelector(s);
    const KEY = 'nvn_tasks_v1';
    const KEEP_DAYS = 7;
    const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
    const fmtDate = (s) => { const d = parseYmd(s); return `${DOW[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const taskTs = (t) => new Date(`${t.date}T${t.time}:00`).getTime();
    const svg = {
      tick: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
      cal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M12 13v4M10 15h4"/></svg>',
      del: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
      move: '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6"/></svg>',
    };

    let tasks = [];
    let tab = 'today';
    let selDate = ymd(new Date());
    let calMonth = new Date(); calMonth.setDate(1);
    let swReg = null;
    let rec = null;
    let lastDay = ymd(new Date());

    /* ---------- Lưu trữ ---------- */
    function load() {
      try { tasks = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { tasks = []; }
      purge();
    }
    function purge() {
      const cutoff = ymd(addDays(new Date(), -KEEP_DAYS));
      const before = tasks.length;
      tasks = tasks.filter((t) => t.date >= cutoff);
      return before !== tasks.length;
    }
    function persist() { localStorage.setItem(KEY, JSON.stringify(tasks)); }
    function save() { persist(); syncReminders(); }

    /* ---------- IndexedDB (chia sẻ danh sách nhắc với service worker) ---------- */
    function openDb() {
      return new Promise((res, rej) => {
        const r = indexedDB.open('nvn', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    async function dbGet(k) {
      const db = await openDb();
      return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    }
    async function dbSet(k, v) {
      const db = await openDb();
      return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    }

    /* ---------- Thông báo ---------- */
    async function syncReminders() {
      try {
        const old = (await dbGet('reminders')) || [];
        let changed = false;
        for (const r of old) {
          if (r.fired) { const t = tasks.find((x) => x.id === r.id); if (t && !t.notified) { t.notified = true; changed = true; } }
        }
        if (changed) persist();
        const now = Date.now();
        const list = tasks.filter((t) => t.time && !t.done && !t.notified)
          .map((t) => ({ id: t.id, title: t.title, ts: taskTs(t), fired: false }))
          .filter((r) => r.ts > now - 12 * 3600e3);
        await dbSet('reminders', list);
        list.forEach((r) => { if (r.ts > now) scheduleTrigger(r); });
        if (changed) render();
      } catch (e) { /* bỏ qua */ }
    }
    // Hẹn giờ sẵn ở hệ thống (chỉ một số bản Chrome Android hỗ trợ)
    async function scheduleTrigger(r) {
      try {
        if (!swReg || typeof TimestampTrigger === 'undefined' || !('showTrigger' in Notification.prototype) || Notification.permission !== 'granted') return;
        await swReg.showNotification('⏰ ' + r.title, {
          tag: 'nvn-' + r.id, body: 'Đã đến giờ làm việc này', icon: 'icon-192.png', badge: 'icon-192.png',
          showTrigger: new TimestampTrigger(r.ts), vibrate: [200, 100, 200, 100, 400], requireInteraction: true, data: { id: r.id },
        });
      } catch (e) { /* bỏ qua */ }
    }
    async function cancelNotice(id) {
      try {
        if (!swReg) return;
        const list = await swReg.getNotifications({ tag: 'nvn-' + id, includeTriggered: true });
        list.forEach((n) => n.close());
      } catch (e) { /* bỏ qua */ }
    }
    function beep() {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        [0, 0.28, 0.56].forEach((d) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
          g.gain.setValueAtTime(0.0001, ctx.currentTime + d);
          g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + d + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 0.22);
          o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.25);
        });
      } catch (e) { /* bỏ qua */ }
    }
    async function fire(t) {
      t.notified = true;
      persist();
      if (swReg && 'Notification' in window && Notification.permission === 'granted') {
        try {
          await swReg.showNotification('⏰ ' + t.title, {
            body: `Đã đến giờ: ${t.time}`, tag: 'nvn-' + t.id, icon: 'icon-192.png', badge: 'icon-192.png',
            vibrate: [200, 100, 200, 100, 400], requireInteraction: true, data: { id: t.id },
          });
        } catch (e) { /* bỏ qua */ }
      }
      beep();
      showAlarm(t);
      syncReminders();
    }
    function tick() {
      const now = Date.now();
      let any = false;
      for (const t of tasks) {
        if (!t.time || t.done || t.notified) continue;
        const ts = taskTs(t);
        if (ts <= now) {
          if (now - ts <= 12 * 3600e3) fire(t); else t.notified = true;
          any = true;
        }
      }
      const today = ymd(new Date());
      if (today !== lastDay) { lastDay = today; if (tab === 'today') selDate = today; if (purge()) persist(); any = true; }
      if (any) render(); else refreshLate();
    }
    function refreshLate() {
      const now = Date.now();
      document.querySelectorAll('.item[data-id]').forEach((el) => {
        const t = tasks.find((x) => x.id === el.dataset.id);
        el.classList.toggle('late', !!(t && t.time && !t.done && taskTs(t) < now));
      });
    }
    async function askPermission() {
      if (!('Notification' in window)) { toast('Trình duyệt này không hỗ trợ thông báo.'); return; }
      const r = await Notification.requestPermission();
      if (r === 'granted') { toast('Đã bật thông báo'); syncReminders(); }
      else toast('Thông báo đang bị chặn. Vào Cài đặt trang web để bật lại.');
      renderBanner();
    }

    /* ---------- Thêm / sửa / xoá ---------- */
    function addFromText(text) {
      text = text.trim();
      if (!text) return;
      const base = tab === 'cal' ? selDate : null;
      const p = parseTask(text, new Date(), base);
      const t = { id: uid(), title: p.title, date: p.date, time: p.time, done: false, notified: false, created: Date.now() };
      tasks.push(t);
      save();
      const when = t.time ? `${t.time} · ${fmtDate(t.date)}` : fmtDate(t.date);
      toast(t.time ? `Đã đặt nhắc: ${when}` : `Đã thêm vào ${fmtDate(t.date)}`);
      if (t.time && 'Notification' in window && Notification.permission === 'default') askPermission();
      render();
    }
    function toggle(id) {
      const t = tasks.find((x) => x.id === id);
      if (!t) return;
      t.done = !t.done;
      if (t.done) cancelNotice(id);
      save(); render();
    }
    function remove(id) {
      const i = tasks.findIndex((x) => x.id === id);
      if (i < 0) return;
      const [t] = tasks.splice(i, 1);
      cancelNotice(id);
      save(); render();
      toast('Đã xoá', 'Hoàn tác', () => { tasks.push(t); save(); render(); });
    }
    function moveToToday(id) {
      const t = tasks.find((x) => x.id === id);
      if (!t) return;
      t.date = ymd(new Date()); t.time = null; t.notified = false;
      cancelNotice(id); save(); render();
    }
    function downloadIcs(t) {
      const [y, m, d] = t.date.split('-'); const [hh, mm] = t.time.split(':');
      const esc = (x) => x.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
      const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nhiem vu ngay//VI', 'BEGIN:VEVENT',
        `UID:${t.id}@nhiemvungay`, `DTSTAMP:${stamp}`, `DTSTART:${y}${m}${d}T${hh}${mm}00`, 'DURATION:PT15M',
        `SUMMARY:${esc(t.title)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Nhắc việc', 'TRIGGER:PT0M', 'END:VALARM',
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar;charset=utf-8' }));
      a.download = 'nhac-viec.ics';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }

    /* ---------- Giao diện ---------- */
    function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
    function sortTasks(list) {
      return list.slice().sort((a, b) => {
        if (a.time && b.time) return a.time.localeCompare(b.time);
        if (a.time) return -1; if (b.time) return 1;
        return a.created - b.created;
      });
    }
    function itemEl(t, opts = {}) {
      const li = el('li', 'item' + (t.done ? ' done' : ''));
      li.dataset.id = t.id;
      if (t.time && !t.done && taskTs(t) < Date.now()) li.classList.add('late');
      const box = el('button', 'box', svg.tick);
      box.setAttribute('role', 'checkbox'); box.setAttribute('aria-checked', String(t.done));
      box.setAttribute('aria-label', 'Đánh dấu xong: ' + t.title);
      box.onclick = () => toggle(t.id);
      const body = el('div', 'body');
      const title = el('div', 'title'); title.textContent = t.title;
      const meta = el('div', 'meta');
      if (t.time) { const s = el('span', 'time'); s.textContent = t.time; meta.appendChild(s); }
      if (opts.showDate) { const s = el('span'); s.textContent = fmtDate(t.date); meta.appendChild(s); }
      body.appendChild(title);
      if (meta.childNodes.length) body.appendChild(meta);
      const acts = el('div', 'acts');
      if (opts.move) { const b = el('button', 'ib', svg.move); b.title = 'Chuyển sang hôm nay'; b.setAttribute('aria-label', 'Chuyển sang hôm nay'); b.onclick = () => moveToToday(t.id); acts.appendChild(b); }
      if (t.time && !t.done) { const b = el('button', 'ib', svg.cal); b.title = 'Thêm vào Lịch điện thoại'; b.setAttribute('aria-label', 'Thêm vào Lịch điện thoại'); b.onclick = () => downloadIcs(t); acts.appendChild(b); }
      const d = el('button', 'ib', svg.del); d.title = 'Xoá'; d.setAttribute('aria-label', 'Xoá: ' + t.title); d.onclick = () => remove(t.id);
      acts.appendChild(d);
      li.append(box, body, acts);
      return li;
    }
    function listEl(list, opts) {
      const ul = el('ul', 'list');
      sortTasks(list).forEach((t) => ul.appendChild(itemEl(t, opts)));
      return ul;
    }
    function renderToday(main) {
      const today = ymd(new Date());
      const list = tasks.filter((t) => t.date === today);
      const done = list.filter((t) => t.done).length;
      const card = el('div', 'daycard');
      card.innerHTML = '<h2></h2><div class="bar"><i></i></div><p class="count"></p>';
      card.querySelector('h2').textContent = fmtDate(today);
      card.querySelector('.bar i').style.width = list.length ? (done / list.length * 100) + '%' : '0';
      card.querySelector('.count').textContent = list.length ? `Đã xong ${done}/${list.length} việc` : 'Chưa có việc nào';
      main.appendChild(card);
      if (list.length) main.appendChild(listEl(list));
      else { const e = el('div', 'empty'); e.textContent = 'Gõ hoặc nói việc cần làm ở khung bên dưới. Có giờ thì mình nhắc, không có giờ thì mình ghi vào danh sách hôm nay.'; main.appendChild(e); }
      const backlog = tasks.filter((t) => t.date < today && !t.done);
      if (backlog.length) {
        const h = el('h3'); h.textContent = 'Chưa xong từ những ngày trước';
        main.append(h, listEl(backlog.sort((a, b) => a.date.localeCompare(b.date)), { showDate: true, move: true }));
      }
    }
    function renderCal(main) {
      const y = calMonth.getFullYear(), mo = calMonth.getMonth();
      const head = el('div', 'cal-head');
      const prev = el('button', 'ib', '<svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg>'); prev.setAttribute('aria-label', 'Tháng trước');
      const next = el('button', 'ib', '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>'); next.setAttribute('aria-label', 'Tháng sau');
      const lab = el('b'); lab.textContent = `Tháng ${mo + 1}/${y}`;
      prev.onclick = () => { calMonth = new Date(y, mo - 1, 1); render(); };
      next.onclick = () => { calMonth = new Date(y, mo + 1, 1); render(); };
      head.append(prev, lab, next);
      main.appendChild(head);
      const grid = el('div', 'grid');
      ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].forEach((x) => { const d = el('div', 'dow'); d.textContent = x; grid.appendChild(d); });
      const offset = (new Date(y, mo, 1).getDay() + 6) % 7;
      const days = new Date(y, mo + 1, 0).getDate();
      const today = ymd(new Date());
      for (let i = 0; i < offset; i++) grid.appendChild(el('div', 'cell out'));
      for (let d = 1; d <= days; d++) {
        const key = `${y}-${pad(mo + 1)}-${pad(d)}`;
        const list = tasks.filter((t) => t.date === key);
        const b = el('button', 'cell' + (key === today ? ' today' : '') + (key === selDate ? ' sel' : ''));
        b.setAttribute('aria-label', `${fmtDate(key)}, ${list.length} việc`);
        const n = el('span'); n.textContent = d;
        const dots = el('span', 'dots');
        const allDone = list.length && list.every((t) => t.done);
        list.slice(0, 3).forEach(() => dots.appendChild(el('i', allDone ? 'all' : '')));
        b.append(n, dots);
        b.onclick = () => { selDate = key; render(); };
        grid.appendChild(b);
      }
      main.appendChild(grid);
      const h = el('div', 'seldate'); h.textContent = fmtDate(selDate);
      main.appendChild(h);
      const list = tasks.filter((t) => t.date === selDate);
      if (list.length) main.appendChild(listEl(list));
      else { const e = el('div', 'empty'); e.textContent = 'Ngày này chưa có việc. Nhập ở khung bên dưới để thêm vào ngày này.'; main.appendChild(e); }
    }
    function renderHist(main) {
      let any = false;
      for (let i = 1; i <= KEEP_DAYS; i++) {
        const key = ymd(addDays(new Date(), -i));
        const list = tasks.filter((t) => t.date === key);
        if (!list.length) continue;
        any = true;
        const box = el('section', 'hist-day');
        const h = el('h3'); const a = el('span'); a.textContent = fmtDate(key);
        const b = el('span'); b.textContent = `${list.filter((t) => t.done).length}/${list.length} xong`;
        h.append(a, b);
        box.append(h, listEl(list));
        main.appendChild(box);
      }
      if (!any) { const e = el('div', 'empty'); e.textContent = 'Chưa có công việc nào của 7 ngày gần đây. Việc cũ hơn 7 ngày sẽ tự xoá.'; main.appendChild(e); }
    }
    function render() {
      const main = $('#main');
      const top = main.scrollTop;
      main.innerHTML = '';
      if (tab === 'today') { selDate = ymd(new Date()); renderToday(main); }
      else if (tab === 'cal') renderCal(main);
      else renderHist(main);
      main.scrollTop = top;
      document.querySelectorAll('nav button').forEach((b) => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      const now = new Date();
      $('#sub').textContent = `${DOW[now.getDay()]}, ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
      $('#hint').textContent = tab === 'cal' ? `Việc không nói ngày sẽ thêm vào ${fmtDate(selDate)}` : (tab === 'hist' ? '' : 'Không nói giờ thì tính là việc trong ngày');
      renderBanner();
    }
    function renderBanner() {
      const b = $('#banner');
      b.querySelectorAll('.perm').forEach((x) => x.remove());
      if ('Notification' in window && Notification.permission === 'default') {
        const n = el('div', 'note perm', '<span>Bật thông báo để nhận nhắc hẹn trên thanh thông báo.</span>');
        const btn = el('button'); btn.textContent = 'Bật'; btn.onclick = askPermission;
        n.appendChild(btn); b.appendChild(n);
      } else if ('Notification' in window && Notification.permission === 'denied') {
        const n = el('div', 'note perm', '<span>Thông báo đang bị chặn. Bật lại trong Cài đặt trang web của trình duyệt.</span>');
        b.appendChild(n);
      }
    }
    function showAlarm(t) {
      const b = $('#banner');
      const n = el('div', 'note alarm');
      const s = el('span'); s.textContent = `⏰ ${t.time} · ${t.title}`;
      const g = el('div', 'grp');
      const ok = el('button'); ok.textContent = 'Xong'; ok.onclick = () => { toggle(t.id); n.remove(); };
      const no = el('button', 'ghost'); no.textContent = 'Đóng'; no.onclick = () => n.remove();
      g.append(ok, no); n.append(s, g); b.prepend(n);
    }
    let toastTimer;
    function toast(msg, actionLabel, action) {
      const t = $('#toast');
      t.innerHTML = '';
      const s = el('span'); s.textContent = msg; t.appendChild(s);
      if (actionLabel) { const b = el('button'); b.textContent = actionLabel; b.onclick = () => { action(); t.classList.remove('show'); }; t.appendChild(b); }
      t.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('show'), actionLabel ? 6000 : 3200);
    }

    /* ---------- Micro ---------- */
    function toggleMic() {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { toast('Trình duyệt này không hỗ trợ micro. Hãy mở bằng Chrome.'); return; }
      if (rec) { rec.stop(); return; }
      const inp = $('#inp');
      const r = new SR();
      rec = r;
      r.lang = 'vi-VN'; r.interimResults = true; r.continuous = false;
      r.onresult = (e) => { let txt = ''; for (const x of e.results) txt += x[0].transcript; inp.value = txt; };
      r.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Chưa cho phép dùng micro. Hãy cấp quyền cho trang web.');
        else if (e.error === 'no-speech') toast('Không nghe thấy giọng nói, thử lại nhé.');
        else if (e.error !== 'aborted') toast('Micro gặp lỗi: ' + e.error);
      };
      r.onend = () => {
        $('#mic').classList.remove('on');
        rec = null;
        const txt = inp.value.trim();
        if (txt) { addFromText(txt); inp.value = ''; }
      };
      try { r.start(); $('#mic').classList.add('on'); inp.value = ''; } catch (e) { rec = null; }
    }

    /* ---------- Khởi động ---------- */
    async function initSW() {
      if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
      try {
        swReg = await navigator.serviceWorker.register('sw.js');
        await navigator.serviceWorker.ready;
        if ('periodicSync' in swReg) {
          try {
            const st = await navigator.permissions.query({ name: 'periodic-background-sync' });
            if (st.state === 'granted') await swReg.periodicSync.register('nvn-check', { minInterval: 15 * 60 * 1000 });
          } catch (e) { /* bỏ qua */ }
        }
        syncReminders();
      } catch (e) { /* bỏ qua */ }
    }

    document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
    $('#composer').addEventListener('submit', (e) => { e.preventDefault(); const i = $('#inp'); addFromText(i.value); i.value = ''; });
    $('#mic').addEventListener('click', toggleMic);

    let installEvt = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#install').hidden = false; });
    $('#install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#install').hidden = true; });
    window.addEventListener('appinstalled', () => { $('#install').hidden = true; });

    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (purge()) persist(); syncReminders().then(() => { tick(); render(); }); } });

    load();
    render();
    initSW();
    tick();
    setInterval(tick, 15000);
  })();
}
