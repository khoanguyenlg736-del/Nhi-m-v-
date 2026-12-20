'use strict';

/* ==PARSER-START==
   Đọc câu tiếng Việt, tách ra: nội dung việc, ngày, giờ.
   Không phân biệt dấu (nói sai dấu hoặc gõ không dấu vẫn hiểu), hiểu cả số viết bằng chữ
   ("bảy giờ ba mươi"). Ví dụ: "nhắc tôi nộp bài tập lúc 7 giờ 30 tối mai" */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// Bỏ dấu nhưng giữ nguyên độ dài chuỗi để cắt đúng vị trí trên chuỗi gốc
const fold = (x) => x.split('').map((c) => {
  const l = c.toLowerCase();
  if (l === 'đ') return 'd';
  return l.normalize('NFD')[0];
}).join('');

const NUMS = { khong: 0, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sa6: 6, bay: 7, tam: 8, chin: 9 };

// "bảy giờ ba mươi" -> "7 giờ 30", "hai tiếng nữa" -> "2 tiếng nữa"
function numWordsToDigits(s) {
  let f = fold(s);
  // "sáu" (6) khác "sau" (sau khi): đánh dấu riêng số 6 để không nhầm "sau mười phút"
  const six = /(?<![\p{L}])sáu(?![\p{L}])/giu;
  let q;
  while ((q = six.exec(s))) f = f.slice(0, q.index) + 'sa6' + f.slice(q.index + 3);
  const L = '\\p{L}\\p{N}';
  const D = '(?:mot|hai|ba|bon|tu|nam|sa6|bay|tam|chin)';
  const U = '(?:mot|lam|nam|tu|hai|ba|bon|sa6|bay|tam|chin)';
  const NUM = `(?:${D}\\s+muoi(?:\\s+${U})?|muoi(?:\\s+${U})?|${D}|khong)`;
  const val = (p) => {
    const t = p.trim().split(/\s+/);
    const i = t.indexOf('muoi');
    if (i >= 0) return (i === 0 ? 1 : NUMS[t[0]]) * 10 + (t[i + 1] ? NUMS[t[i + 1]] : 0);
    return NUMS[t[0]];
  };
  const reps = [];
  const run = (src, ok) => {
    const r = new RegExp(src, 'giu');
    let m;
    while ((m = r.exec(f))) if (ok(m)) reps.push({ a: m.index, b: m.index + m[0].length, v: val(m[1]) });
  };
  run(`(?<![${L}])(${NUM})(?=\\s*(?:gio|phut|tieng)(?![${L}]))`, () => true);
  run(`(?<=gio\\s+)(${NUM})(?![${L}])`, (m) => /^\s*phut/.test(f.slice(m.index + m[0].length)) || /muoi/.test(m[0]));
  run(`(?<=(?:ngay|thang)\\s+)(${NUM})(?![${L}])`, (m) => !(m[0] === 'mot' && /ố/i.test(s.slice(m.index, m.index + 3))));
  reps.sort((x, y) => x.a - y.a);
  let out = '', pos = 0;
  for (const r of reps) {
    if (r.a < pos) continue;
    out += s.slice(pos, r.a) + r.v;
    pos = r.b;
  }
  return out + s.slice(pos);
}

function parseTask(input, now = new Date(), defaultDate = null) {
  const L = '\\p{L}\\p{N}';
  const PER = 'sang|trua|chieu|toi|dem';
  let s = numWordsToDigits(' ' + input.normalize('NFC').trim() + ' ');
  let date = null, time = null, period = null, hasDate = false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cut = (a, b) => { s = s.slice(0, a) + ' ' + s.slice(b); };
  // Tìm chỗ khớp đầu tiên (so khớp trên bản không dấu, cắt trên bản gốc)
  const find = (src, ok) => {
    const f = fold(s);
    const r = new RegExp(src, 'giu');
    let m;
    while ((m = r.exec(f))) {
      if (!ok || ok(m, s.slice(m.index, m.index + m[0].length))) return m;
      if (m[0].length === 0) r.lastIndex++;
    }
    return null;
  };
  const isTối = (o) => /ố/i.test(o); // "tối" khác "tôi" (đại từ)
  let m;

  // 1. Thời điểm tương đối: "sau 10 phút nữa", "2 tiếng nữa", "nửa tiếng nữa", "1 tiếng rưỡi nữa"
  m = find(`(?<![${L}])(?:sau\\s*)?(\\d{1,3})\\s*(phut|p(?!\\p{L})|gio|tieng)(?:\\s*(ruoi))?(?:\\s*nua)?(?![${L}])`,
    (mm) => /^sau/.test(mm[0]) || /nua$/.test(mm[0]));
  let relMins = null;
  if (m) {
    const isMin = m[2] === 'phut' || m[2] === 'p';
    relMins = isMin ? +m[1] : +m[1] * 60 + (m[3] ? 30 : 0);
  } else {
    m = find(`(?<![${L}])(?:sau\\s*)?nua\\s*(?:gio|tieng)(?:\\s*nua)?(?![${L}])`);
    if (m) relMins = 30;
  }
  if (m && relMins !== null) {
    const t = new Date(now.getTime() + relMins * 60000);
    date = ymd(t); time = `${pad(t.getHours())}:${pad(t.getMinutes())}`; hasDate = true;
    cut(m.index, m.index + m[0].length);
  }

  // 2. "tối nay", "sáng mai"
  if (!date) {
    m = find(`(?<![${L}])(${PER})\\s+(nay|mai)(?![${L}])`, (mm, o) => !(mm[1] === 'toi' && /ô/i.test(o)));
    if (m) {
      period = m[1];
      date = ymd(m[2] === 'nay' ? today : addDays(today, 1)); hasDate = true;
      cut(m.index, m.index + m[0].length);
    }
  }

  // 3. Ngày
  if (!date) {
    const mk = (d, mo, y, rollMonth) => {
      const year = y ? (y < 100 ? 2000 + y : y) : today.getFullYear();
      let dt = new Date(year, mo - 1, d);
      if (mo < 1 || mo > 12 || d < 1 || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
      if (!y && dt < today) {
        dt = rollMonth ? new Date(today.getFullYear(), today.getMonth() + 1, d) : new Date(year + 1, mo - 1, d);
        if (dt.getDate() !== d) return null;
      }
      return dt;
    };
    const take = (mm, dt) => { date = ymd(dt); hasDate = true; cut(mm.index, mm.index + mm[0].length); };
    let dt = null;
    m = find(`(?:(?<![${L}])ngay\\s*)?(?<![\\d/\\-])(\\d{1,2})\\s*[/\\-]\\s*(\\d{1,2})(?:\\s*[/\\-]\\s*(\\d{2,4}))?(?![\\d/\\-])`);
    if (m && (dt = mk(+m[1], +m[2], m[3] ? +m[3] : 0, false))) take(m, dt);
    if (!date) {
      m = find(`(?<![${L}])ngay\\s*(\\d{1,2})\\s*thang\\s*(\\d{1,2})(?:\\s*nam\\s*(\\d{4}))?(?![${L}])`);
      if (m && (dt = mk(+m[1], +m[2], m[3] ? +m[3] : 0, false))) take(m, dt);
    }
    if (!date) {
      m = find(`(?<![${L}])ngay\\s*(\\d{1,2})(?![${L}])`);
      if (m && (dt = mk(+m[1], today.getMonth() + 1, 0, true))) take(m, dt);
    }
    if (!date) {
      m = find(`(?<![${L}])hom nay(?![${L}])`);
      if (m) take(m, today);
    }
    if (!date) {
      // "Mai" viết hoa giữa câu là tên người, không phải "ngày mai"
      m = find(`(?<![${L}])(?:ngay mai|mai)(?![${L}])`, (mm, o) => !(mm.index > 1 && /^\p{Lu}/u.test(o.slice(-3))));
      if (m) take(m, addDays(today, 1));
    }
    if (!date) {
      m = find(`(?<![${L}])(?:ngay kia|ngay mot|mot)(?![${L}])`, (mm, o) => /kia|ố/i.test(o));
      if (m) take(m, addDays(today, 2));
    }
    if (!date) {
      m = find(`(?<![${L}])(?:thu\\s*(hai|ba|tu|bon|nam|sau|bay|[2-7])|chu\\s*nhat|cn)(?![${L}])`);
      if (m) {
        const map = { hai: 1, ba: 2, tu: 3, bon: 3, nam: 4, sau: 5, bay: 6, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6 };
        const dow = m[1] ? map[m[1]] : 0;
        let diff = (dow - today.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        take(m, addDays(today, diff));
      }
    }
  }

  // 4. Giờ
  if (!time) {
    m = find(`(?<![${L}:])(\\d{1,2})\\s*(?:gio|:|h(?!\\p{L}))\\s*(?:(\\d{1,2})(?:\\s*phut)?|(ruoi))?(?![\\d:])`);
    if (m) {
      let h = +m[1];
      const min = m[3] ? 30 : (m[2] ? +m[2] : 0);
      if (h <= 24 && min <= 59) {
        let start = m.index, end = m.index + m[0].length;
        const f = fold(s);
        let tail = f.slice(end).match(new RegExp(`^\\s*(${PER})(?![${L}])`, 'iu'));
        if (tail && tail[1] === 'toi' && !isTối(s.slice(end, end + tail[0].length))) tail = null;
        let head = f.slice(0, start).match(new RegExp(`(?<![${L}])(${PER})\\s*(?:luc\\s*)?$`, 'iu'));
        if (head && head[1] === 'toi' && !isTối(s.slice(head.index, head.index + 4))) head = null;
        if (tail) { period = tail[1]; end += tail[0].length; }
        else if (head) { period = head[1]; start = head.index; }
        if (period === 'sang') { if (h === 12) h = 0; }
        else if (period === 'trua') { if (h < 10) h += 12; }
        else if (period === 'chieu' || period === 'toi') { if (h < 12) h += 12; }
        else if (period === 'dem') { if (h >= 6 && h < 12) h += 12; else if (h === 12) h = 0; }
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
  const strip = (str, src) => {
    const mm = fold(str).match(new RegExp(src, 'iu'));
    return mm ? str.slice(0, mm.index) + str.slice(mm.index + mm[0].length) : str;
  };
  let t = s.replace(/\s+/g, ' ').trim();
  const lead = `^(?:nhac(?:\\s+nho)?(?:\\s+(?:toi|minh|em|to|giup|gium))*(?:\\s+(?:la|rang|viec))?|(?:hom nay\\s+)?(?:toi|minh)\\s+(?:can|phai|co|muon))(?![${L}])\\s*`;
  const lead2 = `^(?:vao luc|luc|vao|den)(?![${L}])\\s*`;
  const trail = '\\s+(?:vao luc|luc|vao|truoc|den|nhe|nha|nhen)$';
  for (let i = 0; i < 4; i++) {
    t = strip(strip(strip(t, lead), lead2), trail).replace(/^[\s,.;:\-–]+|[\s,.;:\-–]+$/g, '');
  }
  if (!t) t = input.trim();
  t = t.charAt(0).toLocaleUpperCase('vi') + t.slice(1);
  return { title: t, date, time, hasTime: !!time, hasDate };
}
/* ==PARSER-END== */

if (typeof document === 'undefined') {
  if (typeof module !== 'undefined') module.exports = { parseTask, fold };
} else {
  (function () {
    const $ = (s, r = document) => r.querySelector(s);
    const KEY = 'nvn_tasks_v1';
    const KEEP_DAYS = 7;
    const SILENCE_MS = 3000;
    const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
    const fmtDate = (s) => { const d = parseYmd(s); return `${DOW[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const taskTs = (t) => new Date(`${t.date}T${t.time}:00`).getTime();
    const svg = {
      tick: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
      cal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M12 13v4M10 15h4"/></svg>',
      del: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
    };

    let tasks = [];
    let tab = 'today';
    let selDate = ymd(new Date());
    let calMonth = new Date(); calMonth.setDate(1);
    let swReg = null;
    let lastDay = ymd(new Date());
    let pendingRoll = 0;

    /* ---------- Lưu trữ ---------- */
    function load() {
      try { tasks = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { tasks = []; }
      rollover();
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

    /* ---------- Việc chưa làm tự chuyển sang ngày sau ---------- */
    function rollover() {
      const today = ymd(new Date());
      const moved = [];
      for (const t of tasks) {
        if (!t.done && t.date < today) {
          if (!t.carriedFrom) t.carriedFrom = t.date;
          if (t.time) t.carriedTime = t.time;
          t.date = today; t.time = null; t.notified = false;
          moved.push(t);
        }
      }
      if (moved.length) {
        persist();
        pendingRoll += moved.length;
        try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { /* bỏ qua */ }
        notifyRoll(moved);
      }
      return moved.length;
    }
    async function notifyRoll(moved) {
      try {
        if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
        const reg = swReg || await Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(rej, 3000))]);
        await reg.showNotification('⚠ Việc chưa làm từ hôm trước', {
          body: `${moved.length} việc đã chuyển sang hôm nay: ` + moved.slice(0, 3).map((t) => t.title).join(', '),
          tag: 'nvn-roll', icon: 'icon-192.png', badge: 'icon-192.png', vibrate: [200, 100, 200], requireInteraction: true,
        });
      } catch (e) { /* bỏ qua */ }
    }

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
      if (today !== lastDay) {
        lastDay = today;
        rollover();
        if (purge()) persist();
        syncReminders();
        any = true;
      }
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
    const baseDate = () => (tab === 'cal' ? selDate : null);
    function addFromText(text) {
      text = text.trim();
      if (!text) return;
      const p = parseTask(text, new Date(), baseDate());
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
      if (t.carriedFrom && !t.done) {
        const days = Math.max(1, Math.round((parseYmd(t.date) - parseYmd(t.carriedFrom)) / 864e5));
        const w = el('span', 'warn');
        w.textContent = `Trễ ${days} ngày` + (t.carriedTime ? ` · hẹn ${t.carriedTime}` : '');
        meta.appendChild(w);
      }
      if (t.time) { const s = el('span', 'time'); s.textContent = t.time; meta.appendChild(s); }
      if (opts.showDate) { const s = el('span'); s.textContent = fmtDate(t.date); meta.appendChild(s); }
      body.appendChild(title);
      if (meta.childNodes.length) body.appendChild(meta);
      const acts = el('div', 'acts');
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
      if (!any) { const e = el('div', 'empty'); e.textContent = 'Chưa có việc đã xong nào trong 7 ngày gần đây. Việc chưa làm được chuyển sang ngày sau, việc cũ hơn 7 ngày tự xoá.'; main.appendChild(e); }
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
      if (!voice.active) $('#hint').textContent = tab === 'cal' ? `Việc không nói ngày sẽ thêm vào ${fmtDate(selDate)}` : (tab === 'hist' ? '' : 'Không nói giờ thì tính là việc trong ngày');
      renderBanner();
    }
    function renderBanner() {
      const b = $('#banner');
      b.querySelectorAll('.perm, .roll').forEach((x) => x.remove());
      if (pendingRoll > 0) {
        const n = el('div', 'note alarm roll');
        const s = el('span'); s.textContent = `⚠ ${pendingRoll} việc chưa làm từ hôm trước, đã chuyển sang hôm nay.`;
        const ok = el('button'); ok.textContent = 'Đã rõ'; ok.onclick = () => { pendingRoll = 0; renderBanner(); };
        n.append(s, ok); b.appendChild(n);
      }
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

    /* ---------- Đoán ý sau khi nói ---------- */
    let pv = null;
    const parseWith = (text) => parseTask(text, new Date(), baseDate());
    function simWords(a, b) {
      const A = new Set(fold(a).split(/\W+/).filter(Boolean)), B = new Set(fold(b).split(/\W+/).filter(Boolean));
      if (!A.size || !B.size) return 0;
      let c = 0; A.forEach((w) => { if (B.has(w)) c++; });
      return c / Math.max(A.size, B.size);
    }
    // Chọn cách nghe có ngày/giờ rõ ràng nhất; nếu bản đầu đã có thì giữ nguyên
    function pickBest(variants) {
      const ps = variants.map(parseWith);
      if (ps[0].hasTime || ps[0].hasDate) return 0;
      for (let i = 1; i < ps.length; i++) if (ps[i].hasTime && simWords(ps[i].title, ps[0].title) >= 0.5) return i;
      return 0;
    }
    function closePreview() { if (pv) { clearInterval(pv.iv); pv.node.remove(); pv = null; } }
    function showPreview(variants) {
      closePreview();
      let cur = pickBest(variants);
      let secs = 5;
      const node = el('div', 'note preview');
      const lab = el('div', 'pv-label'); lab.textContent = 'Mình hiểu là:';
      const ttl = el('div', 'pv-title');
      const meta = el('div', 'pv-meta');
      const chips = el('div', 'chips');
      const grp = el('div', 'grp');
      const save = el('button'); const edit = el('button', 'ghost'); const drop = el('button', 'ghost');
      edit.textContent = 'Sửa'; drop.textContent = 'Bỏ';
      grp.append(drop, edit, save);
      node.append(lab, ttl, meta, chips, grp);
      const stopCount = () => { if (pv && pv.iv) { clearInterval(pv.iv); pv.iv = null; } save.textContent = 'Lưu'; };
      const doSave = () => { const text = variants[cur]; closePreview(); addFromText(text); };
      const draw = () => {
        const p = parseWith(variants[cur]);
        ttl.textContent = p.title;
        meta.textContent = p.time ? `⏰ ${p.time} · ${fmtDate(p.date)}` : `Không có giờ · ${fmtDate(p.date)}`;
        chips.innerHTML = '';
        if (variants.length > 1) {
          const l = el('div', 'pv-label'); l.textContent = 'Hoặc bạn nói:'; chips.appendChild(l);
          variants.forEach((v, i) => {
            if (i === cur) return;
            const c = el('button', 'chip'); c.type = 'button'; c.textContent = v;
            c.onclick = () => { cur = i; stopCount(); draw(); };
            chips.appendChild(c);
          });
        }
      };
      save.onclick = doSave;
      edit.onclick = () => { const text = variants[cur]; closePreview(); $('#inp').value = text; $('#inp').focus(); };
      drop.onclick = closePreview;
      node.addEventListener('pointerdown', stopCount);
      draw();
      save.textContent = `Lưu (${secs})`;
      pv = { node, iv: setInterval(() => { secs--; if (secs <= 0) doSave(); else save.textContent = `Lưu (${secs})`; }, 1000) };
      $('#banner').prepend(node);
    }

    /* ---------- Micro: ngưng nói 3 giây là tự lưu ---------- */
    const voice = { active: false, finishing: false, base: [], cur: [], last: 0, started: 0, began: false, rec: null, timer: null, guard: null, fromLaunch: false };
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const segText = (segs, k) => segs.map((s) => s[Math.min(k, s.length - 1)]).join(' ').replace(/\s+/g, ' ').trim();
    // Một số máy trả kết quả cộng dồn, bỏ phần bị lặp
    const dedupeSegs = (segs) => {
      const out = [];
      for (const s of segs) {
        const prev = out[out.length - 1];
        if (prev && fold(s[0]).startsWith(fold(prev[0]))) out[out.length - 1] = s; else out.push(s);
      }
      return out;
    };
    function setMicUI() { $('#mic').classList.toggle('on', voice.active); }
    function newRec() {
      const r = new SR();
      r.lang = 'vi-VN'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 5;
      r.onstart = () => { voice.began = true; };
      r.onresult = (e) => {
        const cur = [];
        for (let i = 0; i < e.results.length; i++) {
          const alts = [];
          for (let j = 0; j < e.results[i].length; j++) { const tx = e.results[i][j].transcript.trim(); if (tx) alts.push(tx); }
          if (alts.length) cur.push(alts);
        }
        voice.cur = cur;
        voice.last = Date.now();
        $('#inp').value = segText(dedupeSegs(voice.base.concat(cur)), 0);
      };
      r.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { abortVoice('Chưa cho phép dùng micro. Hãy cấp quyền cho trang web.'); if (voice.fromLaunch) showTap(); }
        else if (e.error === 'audio-capture') abortVoice('Không tìm thấy micro.');
        else if (e.error === 'network') abortVoice('Cần có mạng để nhận dạng giọng nói.');
      };
      r.onend = () => {
        if (!voice.active) return;
        if (voice.finishing) { completeVoice(); return; }
        // Trình duyệt tự ngắt sớm: nối tiếp phiên nghe mới
        voice.base = dedupeSegs(voice.base.concat(voice.cur)); voice.cur = [];
        try { voice.rec = newRec(); voice.rec.start(); } catch (err) { completeVoice(); }
      };
      return r;
    }
    function resetVoice() {
      clearInterval(voice.timer); clearTimeout(voice.guard);
      voice.active = false; voice.finishing = false; voice.rec = null; setMicUI();
    }
    function abortVoice(msg) { resetVoice(); $('#inp').value = ''; $('#hint').textContent = ''; if (msg) toast(msg); render(); }
    function startVoice() {
      if (!SR) { toast('Trình duyệt này không hỗ trợ micro. Hãy mở bằng Chrome.'); return false; }
      if (voice.active) return true;
      closePreview();
      Object.assign(voice, { active: true, finishing: false, base: [], cur: [], last: Date.now(), started: Date.now(), began: false });
      $('#inp').value = '';
      try { voice.rec = newRec(); voice.rec.start(); } catch (e) { abortVoice('Không bật được micro.'); return false; }
      setMicUI();
      $('#hint').textContent = 'Đang nghe… ngưng nói 3 giây để lưu';
      voice.timer = setInterval(() => {
        if (voice.finishing) return;
        const has = $('#inp').value.trim();
        if (has && Date.now() - voice.last >= SILENCE_MS) finishVoice();
        else if (!has && Date.now() - voice.started > 10000) finishVoice();
      }, 300);
      if (voice.fromLaunch) {
        clearTimeout(voice.guard);
        voice.guard = setTimeout(() => { if (voice.active && !voice.began) { try { voice.rec.abort(); } catch (e) { /* bỏ qua */ } abortVoice(); showTap(); } }, 2500);
      }
      return true;
    }
    function finishVoice() {
      if (!voice.active || voice.finishing) return;
      voice.finishing = true;
      clearInterval(voice.timer);
      try { voice.rec.stop(); } catch (e) { completeVoice(); return; }
      setTimeout(completeVoice, 1500); // phòng khi trình duyệt không báo kết thúc
    }
    function completeVoice() {
      if (!voice.active) return;
      const segs = dedupeSegs(voice.base.concat(voice.cur));
      resetVoice();
      $('#inp').value = '';
      render();
      if (!segs.length) { toast('Không nghe thấy gì, thử lại nhé.'); return; }
      const variants = [...new Set([0, 1, 2].map((k) => segText(segs, k)))].filter(Boolean);
      showPreview(variants);
    }
    function toggleMic() { if (voice.active) finishVoice(); else startVoice(); }

    /* ---------- Mở từ biểu tượng app (nhấn giữ → "Nói nhiệm vụ") ---------- */
    function showTap() { $('#tap').hidden = false; }
    $('#tap').addEventListener('click', () => { $('#tap').hidden = true; voice.fromLaunch = false; startVoice(); });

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
    $('#mic').addEventListener('click', () => { voice.fromLaunch = false; toggleMic(); });

    let installEvt = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#install').hidden = false; });
    $('#install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#install').hidden = true; });
    window.addEventListener('appinstalled', () => { $('#install').hidden = true; });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      lastDay = ymd(new Date());
      rollover();
      if (purge()) persist();
      syncReminders().then(() => { tick(); render(); });
    });

    load();
    render();
    initSW();
    tick();
    setInterval(tick, 15000);

    if (new URLSearchParams(location.search).get('mic')) {
      history.replaceState(null, '', location.pathname);
      voice.fromLaunch = true;
      setTimeout(startVoice, 400);
    }
  })();
}
