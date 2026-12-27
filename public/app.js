'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayISO = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
const fmtDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date';
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const daysUntil = iso => Math.round((new Date(iso + 'T00:00:00') - new Date(todayISO() + 'T00:00:00')) / 864e5);

function seed() {
  return {
    demo: true, name: 'Siddhartha', theme: 'dark',
    tasks: [
      { id: uid(), title: 'Demo: Review internship applications', due: todayISO(0), priority: 'high', category: 'Career', assignee: 'Me', done: false, notes: 'Demo seed — edit or clear in Settings.' },
      { id: uid(), title: 'Demo: Pay electricity bill', due: todayISO(2), priority: 'high', category: 'Bills', assignee: 'Me', done: false, notes: '' },
      { id: uid(), title: 'Demo: Prepare final-year project viva', due: todayISO(5), priority: 'medium', category: 'College', assignee: 'Me', done: false, notes: '' },
      { id: uid(), title: 'Demo: Renew library book', due: todayISO(-1), priority: 'low', category: 'Personal', assignee: 'Me', done: false, notes: '' }
    ],
    docs: [
      { id: uid(), name: 'Demo — Internship offer notes.txt', category: 'Career', size: 412, added: todayISO(0), summary: 'Demo document. Mentions a joining date and a stipend amount so extraction can be previewed.', dates: [todayISO(14)], amounts: [15000], text: 'Demo offer notes. Joining in two weeks. Stipend 15000 per month. Carry ID card and resume.' }
    ],
    expenses: [
      { id: uid(), name: 'Demo: Spotify Premium', amount: 119, category: 'Subscription', date: todayISO(-3), recurring: true },
      { id: uid(), name: 'Demo: Spotify Premium', amount: 119, category: 'Subscription', date: todayISO(-3), recurring: true },
      { id: uid(), name: 'Demo: Groceries', amount: 1450, category: 'Food', date: todayISO(-2), recurring: false },
      { id: uid(), name: 'Demo: Metro / travel', amount: 420, category: 'Travel', date: todayISO(-1), recurring: false },
      { id: uid(), name: 'Demo: Cloud storage', amount: 149, category: 'Subscription', date: todayISO(-6), recurring: true }
    ],
    vault: { pinHash: '', info: '', contacts: [], log: [] },
    family: [ { id: uid(), name: 'Demo: Family member', relation: 'Family', phone: '' } ],
    savedOpps: [],
    chat: [ { role: 'ai', text: 'Hi, I am your LIFEOS assistant. Try: “add task submit assignment tomorrow”, “add expense 450 food”, “what is due this week?”, “summarize my life”, or “search documents internship”. I run on-device with rule-based parsing — nothing you type leaves this browser.' } ]
  };
}
let state;
try { state = JSON.parse(localStorage.getItem('lifeos-v1')) || seed(); } catch { state = seed(); }
let view = 'overview', vaultUnlocked = false, deferredInstall = null, oppCache = null, taskFilter = 'all', docQuery = '', oppFilter = 'All';

function save() { localStorage.setItem('lifeos-v1', JSON.stringify(state)); renderNav(); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); }

const NAV = [
  ['overview', '◈', 'Overview'], ['assistant', '✦', 'AI Assistant'], ['documents', '▤', 'My Documents'],
  ['tasks', '✓', 'Tasks & Reminders'], ['schedule','◷','Schedule'], ['games','🎮','Quests & Games'], ['finance', '₹', 'Finance'], ['vault', '⬢', 'Emergency Vault'],
  ['family', '♡', 'Family'], ['opportunities', '◎', 'Opportunities'], ['settings', '⚙', 'Settings']
];
function openTasks() { return state.tasks.filter(t => !t.done); }
function renderNav() {
  $('#nav').innerHTML = NAV.map(([id, ic, label]) => {
    const badge = id === 'tasks' && openTasks().length ? `<span class="badge">${openTasks().length}</span>` : '';
    return `<button class="nav-item ${view === id ? 'active' : ''}" data-view="${id}"><span class="ic">${ic}</span>${label}${badge}</button>`;
  }).join('');
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; closeMenu(); render(); });
  $('#demoPill').style.display = state.demo ? '' : 'none';
  $('#avatar').textContent = (state.name || 'L').trim()[0].toUpperCase();
  document.documentElement.dataset.theme = state.theme || 'dark';
  const hud=$('#hud'); if(hud && state.game){ const g=state.game; hud.innerHTML=`<span class="hud-pill level">Lv ${levelOf(g.xp)}</span><span class="hud-pill">⚡ ${g.xp} XP</span><span class="hud-pill">🪙 ${g.coins}</span><span class="hud-pill">🔥 ${g.streak}d</span>`; }
}
function closeMenu() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); }
$('#menuBtn').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').classList.add('show'); };
$('#scrim').onclick = closeMenu;
$('#themeBtn').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; save(); toast(state.theme === 'dark' ? 'Dark mode' : 'Light mode'); };
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; $('#installBtn').hidden = false; });
$('#installBtn').onclick = async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $('#installBtn').hidden = true; };
$('#globalSearch').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.value.trim()) { view = 'assistant'; askAI('search ' + e.target.value.trim()); e.target.value = ''; } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

function taskRow(t) {
  const d = t.due ? daysUntil(t.due) : null;
  const dueTag = t.done ? '<span class="tag ok">Done</span>' : d === null ? '' : d < 0 ? `<span class="tag hot">${-d}d overdue</span>` : d === 0 ? '<span class="tag warn">Today</span>' : `<span class="tag">in ${d}d</span>`;
  return `<div class="row ${t.done ? 'done' : ''}"><div class="grow"><div class="title">${esc(t.title)}</div>
    <div class="meta">${fmtDate(t.due)}${t.time?' · '+esc(t.time):''} · ${esc(t.category || 'Personal')} · ${esc(t.assignee || 'Me')}${t.notes ? ' · ' + esc(t.notes) : ''}</div>
    <span class="tag ${t.priority === 'high' ? 'hot' : t.priority === 'medium' ? 'warn' : ''}">${esc(t.priority)} priority</span>${dueTag}</div>
    <div class="actions">
      <button class="btn sm" data-act="toggle" data-id="${t.id}">${t.done ? 'Reopen' : 'Complete'}</button>
      ${t.done ? '' : `<button class="btn sm" data-act="snooze" data-id="${t.id}">Snooze 1d</button>`}
      <button class="btn sm danger" data-act="del-task" data-id="${t.id}">Delete</button>
    </div></div>`;
}
function sortedTasks(list) { const p = { high: 0, medium: 1, low: 2 }; return [...list].sort((a, b) => (a.done - b.done) || (p[a.priority] - p[b.priority]) || String(a.due).localeCompare(String(b.due))); }
function bindTaskActions(root = document) {
  root.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
    const t = state.tasks.find(x => x.id === b.dataset.id); if (!t) return;
    if (b.dataset.act === 'toggle') { t.done = !t.done; if(t.done && !t.xpAwarded){ t.xpAwarded=true; t.doneAt=todayISO(); award(t.priority==='high'?50:t.priority==='medium'?30:15, t.priority==='high'?15:8, 'Task complete'); } else toast(t.done ? 'Completed ✓' : 'Reopened'); }
    if (b.dataset.act === 'snooze') { const d = new Date((t.due || todayISO()) + 'T00:00:00'); d.setDate(d.getDate() + 1); t.due = d.toISOString().slice(0, 10); toast('Snoozed to ' + fmtDate(t.due)); }
    if (b.dataset.act === 'del-task') { state.tasks = state.tasks.filter(x => x.id !== t.id); toast('Task deleted'); }
    save(); render();
  });
}
function monthExpenses() { const m = todayISO().slice(0, 7); return state.expenses.filter(e => String(e.date).startsWith(m)); }
function duplicates() {
  const seen = {}, dups = [];
  state.expenses.filter(e => e.recurring).forEach(e => { const k = e.name.toLowerCase().replace(/^demo:\s*/, '') + '|' + e.amount; if (seen[k]) dups.push(e); else seen[k] = e; });
  return dups;
}
function calendarHTML() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  const dueDays = new Set(openTasks().filter(t => t.due && t.due.startsWith(todayISO().slice(0, 7))).map(t => Number(t.due.slice(8))));
  let cells = ['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => `<div class="head">${d}</div>`).join('') + '<div></div>'.repeat(first);
  for (let d = 1; d <= days; d++) cells += `<div class="${d === now.getDate() ? 'today' : dueDays.has(d) ? 'has' : ''}">${d}</div>`;
  return `<h3>${now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h3><div class="cal">${cells}</div><p class="muted small">Outlined days have open tasks due.</p>`;
}

/* ---------- AI assistant: on-device rule-based parsing ---------- */
function parseDateWord(text) {
  const t = text.toLowerCase();
  if (/\btomorrow\b/.test(t)) return todayISO(1);
  if (/\btoday\b|\btonight\b/.test(t)) return todayISO(0);
  const inDays = t.match(/\bin (\d+) days?\b/); if (inDays) return todayISO(Number(inDays[1]));
  const iso = t.match(/\b(20\d{2}-\d{2}-\d{2})\b/); if (iso) return iso[1];
  const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  for (let i = 0; i < 7; i++) if (t.includes(days[i])) { const diff = (i - new Date().getDay() + 7) % 7 || 7; return todayISO(diff); }
  return todayISO(1);
}
function cleanTitle(s) { return s.replace(/\b(today|tonight|tomorrow|in \d+ days?|on (monday|tuesday|wednesday|thursday|friday|saturday|sunday)|20\d{2}-\d{2}-\d{2})\b/gi, '').replace(/\s+/g, ' ').trim().replace(/^[.:-]+|[.:-]+$/g, ''); }
function lifeSummary() {
  const open = sortedTasks(openTasks()), overdue = open.filter(t => t.due && daysUntil(t.due) < 0);
  const week = open.filter(t => t.due && daysUntil(t.due) >= 0 && daysUntil(t.due) <= 7);
  const spend = monthExpenses().reduce((s, e) => s + Number(e.amount), 0);
  const subs = state.expenses.filter(e => e.recurring).reduce((s, e) => s + Number(e.amount), 0);
  const dups = duplicates();
  return `Here is your life at a glance${state.demo ? ' (demo data included)' : ''}:\n• ${open.length} open tasks${overdue.length ? `, ${overdue.length} overdue: ${overdue.map(t => t.title).join('; ')}` : ', none overdue'}.\n• Due in 7 days: ${week.length ? week.map(t => `${t.title} (${fmtDate(t.due)})`).join('; ') : 'nothing'}.\n• ${state.docs.length} documents stored. ${state.family.length} family member(s).\n• Spending this month: ${money(spend)}. Recurring subscriptions total ${money(subs)}/cycle${dups.length ? `. ⚠ Possible duplicate subscription: ${dups.map(d => d.name).join(', ')}` : ''}.\nTop priority: ${open[0] ? open[0].title + ' — ' + fmtDate(open[0].due) : 'all clear 🎉'}`;
}
function searchAll(q) {
  q = q.toLowerCase();
  const tasks = state.tasks.filter(t => (t.title + ' ' + t.category + ' ' + (t.notes || '')).toLowerCase().includes(q));
  const docs = state.docs.filter(d => (d.name + ' ' + d.category + ' ' + d.summary + ' ' + (d.text || '')).toLowerCase().includes(q));
  const exps = state.expenses.filter(e => (e.name + ' ' + e.category).toLowerCase().includes(q));
  if (!tasks.length && !docs.length && !exps.length) return `Nothing found for “${q}” in tasks, documents or expenses. I only search what you have stored here — I will not invent results.`;
  return [`Results for “${q}”:`,
    tasks.length ? `Tasks:\n${tasks.map(t => `• ${t.title} — ${fmtDate(t.due)}${t.done ? ' (done)' : ''}`).join('\n')}` : '',
    docs.length ? `Documents:\n${docs.map(d => `• ${d.name} (${d.category}) — ${d.summary}`).join('\n')}` : '',
    exps.length ? `Expenses:\n${exps.map(e => `• ${e.name} — ${money(e.amount)} on ${fmtDate(e.date)}`).join('\n')}` : ''
  ].filter(Boolean).join('\n\n');
}
function aiReply(raw) {
  const text = raw.trim(), t = text.toLowerCase();
  let m;
  if (/^(hi|hello|hey)\b/.test(t)) return `Hello ${state.name}. Ask me to add a task, log an expense, search your documents, or summarize your life.`;
  if (/(summar|overview|my life|daily brief|what.*today)/.test(t) && !/document/.test(t)) return lifeSummary();
  if (/(due|deadline|upcoming|this week|overdue)/.test(t)) {
    const open = sortedTasks(openTasks());
    return open.length ? 'Upcoming deadlines:\n' + open.slice(0, 10).map(x => `• ${x.title} — ${fmtDate(x.due)} (${x.priority})`).join('\n') : 'No open deadlines. All clear 🎉';
  }
  if ((m = text.match(/^(?:please\s+)?(?:add|create|new)\s+(?:a\s+)?(?:task|reminder|todo)[:\s]+(.+)$/i)) || (m = text.match(/^remind me to\s+(.+)$/i))) {
    const title = cleanTitle(m[1]) || 'Untitled task';
    const task = { id: uid(), title: title[0].toUpperCase() + title.slice(1), due: parseDateWord(text), priority: /urgent|important|high/.test(t) ? 'high' : 'medium', category: 'Personal', assignee: 'Me', done: false, notes: 'Added via AI Assistant' };
    state.tasks.push(task); state.demo = state.demo && false;
    return `✓ Task added: “${task.title}” due ${fmtDate(task.due)} (${task.priority} priority). Find it in Tasks & Reminders.`;
  }
  if ((m = text.match(/(?:add|log|record)?\s*expense[:\s]+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(?:for|on)?\s*(.*)$/i)) && /(expense|spent|paid)/.test(t)) {
    const amount = Number(m[1].replace(/,/g, '')), label = cleanTitle(m[2] || 'Expense') || 'Expense';
    state.expenses.push({ id: uid(), name: label[0].toUpperCase() + label.slice(1), amount, category: 'General', date: todayISO(), recurring: /subscription|monthly|recurring/.test(t) });
    return `✓ Expense logged: ${money(amount)} for ${label}. This month total is now ${money(monthExpenses().reduce((s, e) => s + Number(e.amount), 0))}.`;
  }
  if ((m = text.match(/^(?:search|find|look up)(?:\s+(?:documents?|docs?|tasks?))?[:\s]+(.+)$/i))) return searchAll(m[1].trim());
  if (/(finance|spending|subscription|budget|expense)/.test(t)) {
    const dups = duplicates();
    return `This month you have logged ${money(monthExpenses().reduce((s, e) => s + Number(e.amount), 0))} across ${monthExpenses().length} entries. Recurring: ${state.expenses.filter(e => e.recurring).map(e => `${e.name} ${money(e.amount)}`).join(', ') || 'none'}.${dups.length ? `\n⚠ Possible duplicates to review: ${dups.map(d => d.name).join(', ')}` : ''}\nI never initiate payments — I only help you see them coming.`;
  }
  if (/(document|doc|file)/.test(t)) return state.docs.length ? 'Your documents:\n' + state.docs.map(d => `• ${d.name} (${d.category})${d.dates.length ? ' — dates: ' + d.dates.map(fmtDate).join(', ') : ''}${d.amounts.length ? ' — amounts: ' + d.amounts.map(money).join(', ') : ''}`).join('\n') : 'No documents yet. Upload one in My Documents.';
  if (/(opportunit|internship|scholarship|job)/.test(t)) return 'Open Opportunities for curated internships, scholarships and student benefits with official source links. Always verify deadlines at the source — I will not invent eligibility.';
  if (/(help|what can you do)/.test(t)) return 'Try:\n• “add task submit assignment tomorrow”\n• “remind me to call home on friday”\n• “add expense 450 food”\n• “what is due this week?”\n• “summarize my life”\n• “search internship”\n• “show my subscriptions”';
  return `I understood “${text}” but I am an on-device assistant with a fixed skill set, so I will not pretend. Try “help”, “add task … tomorrow”, “add expense 450 food”, “what is due this week?” or “search …”.`;
}
function askAI(text) {
  state.chat.push({ role: 'user', text });
  state.chat.push({ role: 'ai', text: aiReply(text) });
  if (state.chat.length > 80) state.chat = state.chat.slice(-80);
  save(); render();
  const chat = $('#chat'); if (chat) chat.scrollTop = chat.scrollHeight;
}

/* ---------- Views ---------- */
function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function recommendations() {
  const recs = [];
  const overdue = openTasks().filter(t => t.due && daysUntil(t.due) < 0);
  if (overdue.length) recs.push(`Clear ${overdue.length} overdue task(s) first — start with “${overdue[0].title}”.`);
  duplicates().forEach(d => recs.push(`Review possible duplicate subscription “${d.name}” (${money(d.amount)}) in Finance.`));
  const soon = openTasks().filter(t => t.due && daysUntil(t.due) >= 0 && daysUntil(t.due) <= 2);
  if (soon.length) recs.push(`${soon.length} deadline(s) in the next 2 days. Block time today.`);
  if (!state.vault.pinHash) recs.push('Set a PIN in Emergency Vault so critical info is ready before you need it.');
  if (!state.docs.length) recs.push('Upload your first document — LIFEOS will extract dates and amounts.');
  if (!recs.length) recs.push('Everything looks under control. Check Opportunities for your next move.');
  return recs;
}
function viewOverview() {
  const open = sortedTasks(openTasks()), spend = monthExpenses().reduce((s, e) => s + Number(e.amount), 0);
  const cats = {}; monthExpenses().forEach(e => cats[e.category] = (cats[e.category] || 0) + Number(e.amount));
  const max = Math.max(1, ...Object.values(cats));
  return `<section class="hero"><div class="eyebrow">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
    <h1>${greeting()}, ${esc(state.name)}.</h1>
    <p class="muted" style="max-width:640px">Never forget an important thing. Never lose control of your life. ${state.demo ? 'You are exploring with clearly-labelled demo data — clear it anytime in Settings.' : 'Here is what needs you today.'}</p>
    <form class="ask" id="heroAsk"><input id="heroInput" placeholder="Ask LIFEOS…  “add task pay rent tomorrow”" aria-label="Ask LIFEOS"><button class="btn primary">Ask</button></form></section>
  ${gameHeroHTML()}
  <div class="grid">
    <div class="card span4"><div class="stat">${open.length}</div><div class="stat-label">Open tasks · ${open.filter(t => t.due && daysUntil(t.due) < 0).length} overdue</div></div>
    <div class="card span4"><div class="stat">${money(spend)}</div><div class="stat-label">Logged spending this month</div></div>
    <div class="card span4"><div class="stat">${state.docs.length}</div><div class="stat-label">Documents · ${state.family.length} family member(s)</div></div>
    <div class="card span8"><h2>Today's priorities</h2><p class="muted small">Sorted by priority, then due date.</p>
      <div class="list">${open.slice(0, 5).map(taskRow).join('') || '<div class="empty">All clear 🎉 Add a task above or in Tasks.</div>'}</div></div>
    <div class="card span4">${calendarHTML()}</div>
    <div class="card span6"><h2>Financial overview</h2><p class="muted small">This month, by category. LIFEOS never initiates payments.</p>
      ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="bar-row"><span>${esc(c)}</span><span class="bar"><i style="width:${Math.round(v / max * 100)}%"></i></span><strong>${money(v)}</strong></div>`).join('') || '<div class="empty">No expenses logged this month.</div>'}
      ${duplicates().length ? `<p class="small" style="color:var(--warn)">⚠ Possible duplicate subscription detected — review in Finance.</p>` : ''}</div>
    <div class="card span6"><h2>Recommended actions</h2><div class="list">${recommendations().map(r => `<div class="row"><div class="grow">${esc(r)}</div></div>`).join('')}</div>
      <h3 style="margin-top:18px">Family activity</h3><p class="muted small">${state.tasks.filter(t => t.assignee && t.assignee !== 'Me' && !t.done).length} open task(s) assigned to family. Manage in Family.</p></div>
  </div>`;
}
function viewAssistant() {
  return `<section class="hero"><div class="eyebrow">AI Assistant</div><h1>Talk to your life.</h1>
    <p class="muted">Natural-language commands, parsed on-device. Verified facts come only from what you stored — assumptions are never presented as facts.</p></section>
  <div class="card"><div class="chat" id="chat">${state.chat.map(m => `<div class="msg ${m.role}">${esc(m.text)}</div>`).join('')}</div>
    <div class="chips">${['Summarize my life', 'What is due this week?', 'Add task review notes tomorrow', 'Add expense 450 food', 'Show my subscriptions', 'Help'].map(c => `<button class="chip" data-chip="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <form class="ask" id="chatForm"><input id="chatInput" placeholder="Type a command…" autocomplete="off" aria-label="Message LIFEOS assistant"><button class="btn primary">Send</button></form>
    <button class="btn ghost sm" id="clearChat" style="margin-top:10px">Clear conversation</button></div>`;
}
function categorize(name, text) {
  const s = (name + ' ' + text).toLowerCase();
  if (/invoice|bill|receipt|payment|rent|electricity/.test(s)) return 'Bills & Receipts';
  if (/offer|internship|job|resume|cv|joining/.test(s)) return 'Career';
  if (/exam|college|university|semester|marksheet|certificate|course/.test(s)) return 'Education';
  if (/passport|aadhaar|pan card|licence|license|id card|visa/.test(s)) return 'Identity';
  if (/medical|hospital|prescription|health|insurance/.test(s)) return 'Health';
  if (/bank|statement|tax|salary|loan/.test(s)) return 'Finance';
  return 'General';
}
function extract(text) {
  const dates = [...new Set([...text.matchAll(/\b(20\d{2}-\d{2}-\d{2})\b/g)].map(m => m[1]))];
  [...text.matchAll(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/g)].forEach(m => dates.push(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`));
  const amounts = [...new Set([...text.matchAll(/(?:₹|rs\.?|inr|amount|total|stipend|fee)\s*:?\s*([\d,]+(?:\.\d+)?)/gi)].map(m => Number(m[1].replace(/,/g, ''))).filter(n => n > 0))];
  return { dates, amounts };
}
function viewDocuments() {
  const q = docQuery.toLowerCase();
  const docs = state.docs.filter(d => !q || (d.name + d.category + d.summary + (d.text || '')).toLowerCase().includes(q));
  return `<section class="hero"><div class="eyebrow">Smart Document Intelligence</div><h1>My Documents</h1>
    <p class="muted">Upload text, Markdown, CSV or JSON for full extraction. PDFs and images are stored as metadata (name, size, category) in this browser build — their contents are never uploaded anywhere.</p>
    <form class="ask" id="docSearchForm"><input id="docSearch" value="${esc(docQuery)}" placeholder="Search documents naturally… e.g. internship"><button class="btn">Search</button></form></section>
  <div class="grid"><div class="card span4"><h2>Add document</h2>
    <form id="docForm" class="form"><label class="full">File<input type="file" id="docFile" required></label>
    <label class="full">Or paste text instead<textarea id="docText" placeholder="Paste document text to extract dates and amounts…"></textarea></label>
    <label class="full">Name for pasted text<input id="docName" placeholder="e.g. Electricity bill June"></label>
    <button class="btn primary full">Add &amp; analyse</button></form>
    <p class="muted small">Extraction finds dates and ₹ amounts, auto-categorises, and summarises. Private documents never leave this device.</p></div>
  <div class="card span8"><h2>${docs.length} document(s)</h2><div class="list">
    ${docs.map(d => `<div class="row"><div class="grow"><div class="title">${esc(d.name)}</div>
      <div class="meta">${esc(d.category)} · ${(d.size / 1024).toFixed(1)} KB · added ${fmtDate(d.added)}</div>
      <div class="meta">${esc(d.summary)}</div>
      ${d.dates.map(x => `<span class="tag warn">📅 ${fmtDate(x)}</span>`).join('')}${d.amounts.map(x => `<span class="tag ok">${money(x)}</span>`).join('')}</div>
      <div class="actions"><button class="btn sm" data-doc-task="${d.id}">Create reminder</button><button class="btn sm danger" data-doc-del="${d.id}">Delete</button></div></div>`).join('') || '<div class="empty">No documents match. Upload one to get started.</div>'}
  </div></div></div>`;
}
function viewTasks() {
  let list = sortedTasks(state.tasks);
  if (taskFilter === 'open') list = list.filter(t => !t.done);
  if (taskFilter === 'done') list = list.filter(t => t.done);
  if (taskFilter === 'week') list = list.filter(t => !t.done && t.due && daysUntil(t.due) <= 7);
  return `<section class="hero"><div class="eyebrow">Deadline Guardian</div><h1>Tasks &amp; Reminders</h1>
    <p class="muted">Exams, bills, renewals, appointments — prioritised, snoozable, completable.</p></section>
  <div class="grid"><div class="card span4"><h2>New task</h2>
    <form id="taskForm" class="form">
      <label class="full">Title<input name="title" required placeholder="e.g. Pay hostel fee"></label>
      <label>Due date<input name="due" type="date" value="${todayISO(1)}" required></label>
      <label>Time<input name="time" type="time" value="09:00"></label><label>Priority<select name="priority"><option>high</option><option selected>medium</option><option>low</option></select></label>
      <label>Category<select name="category"><option>Personal</option><option>College</option><option>Career</option><option>Bills</option><option>Health</option><option>Family</option></select></label>
      <label>Assignee<select name="assignee"><option>Me</option>${state.family.map(f => `<option>${esc(f.name)}</option>`).join('')}</select></label>
      <label class="full">Notes<input name="notes" placeholder="Optional"></label>
      <button class="btn primary full">Add task</button></form></div>
  <div class="card span8"><h2>${list.length} task(s)</h2>
    <div class="chips">${[['all','All'],['open','Open'],['week','Due ≤ 7 days'],['done','Done']].map(([v, l]) => `<button class="chip" data-filter="${v}" style="${taskFilter === v ? 'border-color:var(--accent);color:var(--text)' : ''}">${l}</button>`).join('')}</div>
    <div class="list">${list.map(taskRow).join('') || '<div class="empty">Nothing here. Add a task or ask the assistant.</div>'}</div></div></div>`;
}

function viewFinance() {
  const month = monthExpenses(), total = month.reduce((s, e) => s + Number(e.amount), 0);
  const subs = state.expenses.filter(e => e.recurring), dups = duplicates();
  const cats = {}; month.forEach(e => cats[e.category] = (cats[e.category] || 0) + Number(e.amount));
  const max = Math.max(1, ...Object.values(cats));
  return `<section class="hero"><div class="eyebrow">Personal Finance Awareness</div><h1>Finance</h1>
    <p class="muted">See recurring expenses and forgotten subscriptions before they surprise you. LIFEOS never initiates a payment.</p></section>
  <div class="grid">
    <div class="card span4"><div class="stat">${money(total)}</div><div class="stat-label">Logged this month · ${month.length} entries</div></div>
    <div class="card span4"><div class="stat">${money(subs.reduce((s, e) => s + Number(e.amount), 0))}</div><div class="stat-label">Recurring subscriptions / cycle</div></div>
    <div class="card span4"><div class="stat" style="color:${dups.length ? 'var(--warn)' : 'var(--accent)'}">${dups.length}</div><div class="stat-label">Possible duplicate subscriptions</div></div>
    <div class="card span4"><h2>Log expense</h2><form id="expForm" class="form">
      <label class="full">Name<input name="name" required placeholder="e.g. Spotify Premium"></label>
      <label>Amount ₹<input name="amount" type="number" min="1" step="any" required></label>
      <label>Date<input name="date" type="date" value="${todayISO()}" required></label>
      <label>Category<select name="category"><option>General</option><option>Food</option><option>Travel</option><option>Subscription</option><option>Bills</option><option>College</option><option>Health</option><option>Shopping</option></select></label>
      <label>Recurring?<select name="recurring"><option value="">No</option><option value="1">Yes — subscription</option></select></label>
      <button class="btn primary full">Add expense</button></form>
      <h3 style="margin-top:20px">By category (this month)</h3>
      ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="bar-row"><span>${esc(c)}</span><span class="bar"><i style="width:${Math.round(v / max * 100)}%"></i></span><strong>${money(v)}</strong></div>`).join('') || '<p class="muted small">Nothing logged yet.</p>'}</div>
    <div class="card span8"><h2>All entries</h2>
      ${dups.length ? `<p class="small" style="color:var(--warn)">⚠ Duplicate check: ${dups.map(d => esc(d.name) + ' ' + money(d.amount)).join(', ')} appears more than once as recurring. Delete the extra if it is a mistake.</p>` : ''}
      <div class="list">${[...state.expenses].sort((a, b) => String(b.date).localeCompare(String(a.date))).map(e => `<div class="row"><div class="grow"><div class="title">${esc(e.name)}</div><div class="meta">${esc(e.category)} · ${fmtDate(e.date)}${e.recurring ? ' · recurring' : ''}</div></div><strong>${money(e.amount)}</strong><button class="btn sm danger" data-exp-del="${e.id}">Delete</button></div>`).join('') || '<div class="empty">No expenses yet.</div>'}</div></div>
  </div>`;
}
async function hashPin(pin) {
  try { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lifeos:' + pin)); return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join(''); }
  catch { let h = 0; for (const c of pin) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'fallback-' + h; }
}
function viewVault() {
  if (!state.vault.pinHash) return `<section class="hero"><div class="eyebrow">Emergency Vault</div><h1>Set your vault PIN</h1>
    <p class="muted">Store emergency info and trusted contacts behind a PIN, with an access log. In this browser build the PIN is hashed (SHA-256) and data stays on-device; a production deployment adds server-side encryption at rest and strong authentication — see README.</p></section>
    <div class="card" style="max-width:520px"><form id="pinForm" class="form"><label class="full">New PIN (4–8 digits)<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,8}" required></label><button class="btn primary full">Create vault</button></form></div>`;
  if (!vaultUnlocked) return `<section class="hero"><div class="eyebrow">Emergency Vault</div><h1>Vault locked</h1>
    <p class="muted">Enter your PIN. Every unlock is written to the access log. Nothing here is ever exposed automatically.</p></section>
    <div class="card" style="max-width:520px"><form id="unlockForm" class="form"><label class="full">PIN<input name="pin" type="password" inputmode="numeric" required></label><button class="btn primary full">Unlock</button></form>
    <p class="muted small">${state.vault.log.length} access log entr${state.vault.log.length === 1 ? 'y' : 'ies'} recorded.</p></div>`;
  return `<section class="hero"><div class="eyebrow">Emergency Vault · Unlocked</div><h1>Emergency information</h1>
    <p class="muted">Only share with people you explicitly trust. Lock the vault when done.</p>
    <button class="btn" id="lockBtn">Lock vault</button></section>
  <div class="grid"><div class="card span6"><h2>Essential info</h2>
    <form id="vaultForm" class="form"><label class="full">Blood group, allergies, medicines, insurance, key instructions<textarea name="info" placeholder="e.g. Blood group O+. Allergic to penicillin. Insurance policy in Documents.">${esc(state.vault.info)}</textarea></label>
    <button class="btn primary full">Save securely</button></form>
    <h3 style="margin-top:20px">Access log</h3><div class="list">${[...state.vault.log].reverse().slice(0, 8).map(l => `<div class="row"><div class="grow meta">${esc(l)}</div></div>`).join('') || '<p class="muted small">No accesses yet.</p>'}</div></div>
  <div class="card span6"><h2>Trusted contacts</h2>
    <form id="contactForm" class="form"><label>Name<input name="name" required></label><label>Relation<input name="relation" placeholder="Parent / Partner / Friend"></label>
    <label class="full">Phone<input name="phone" type="tel" required></label><button class="btn primary full">Add trusted contact</button></form>
    <div class="list">${state.vault.contacts.map(c => `<div class="row"><div class="grow"><div class="title">${esc(c.name)}</div><div class="meta">${esc(c.relation || '')} · ${esc(c.phone)}</div></div><a class="btn sm" href="tel:${esc(c.phone)}">Call</a><button class="btn sm danger" data-contact-del="${c.id}">Delete</button></div>`).join('') || '<div class="empty">No trusted contacts yet.</div>'}</div></div></div>`;
}
function viewFamily() {
  const famTasks = state.tasks.filter(t => t.assignee && t.assignee !== 'Me');
  return `<section class="hero"><div class="eyebrow">Family Life Management</div><h1>Family</h1>
    <p class="muted">Coordinate household responsibilities and assign tasks. In this build the group lives on this device; sharing is explicit, never automatic.</p></section>
  <div class="grid"><div class="card span4"><h2>Add member</h2>
    <form id="famForm" class="form"><label class="full">Name<input name="name" required></label>
    <label>Relation<input name="relation" placeholder="Mother / Sibling / Partner"></label><label>Phone<input name="phone" type="tel"></label>
    <button class="btn primary full">Add to family</button></form>
    <div class="list">${state.family.map(f => `<div class="row"><div class="grow"><div class="title">${esc(f.name)}</div><div class="meta">${esc(f.relation || 'Family')}${f.phone ? ' · ' + esc(f.phone) : ''}</div></div><button class="btn sm danger" data-fam-del="${f.id}">Remove</button></div>`).join('') || '<div class="empty">No members yet.</div>'}</div></div>
  <div class="card span8"><h2>Assign a household task</h2>
    <form id="famTaskForm" class="form"><label class="full">Task<input name="title" required placeholder="e.g. Book train tickets"></label>
    <label>Assign to<select name="assignee">${state.family.map(f => `<option>${esc(f.name)}</option>`).join('') || '<option>Me</option>'}</select></label>
    <label>Due<input name="due" type="date" value="${todayISO(2)}" required></label>
    <button class="btn primary full">Assign task</button></form>
    <h3 style="margin-top:20px">Family tasks</h3><div class="list">${sortedTasks(famTasks).map(taskRow).join('') || '<div class="empty">No family tasks assigned yet.</div>'}</div></div></div>`;
}
function viewOpportunities() {
  const list = (oppCache || []).filter(o => oppFilter === 'All' || o.type === oppFilter);
  const types = ['All', ...new Set((oppCache || []).map(o => o.type))];
  return `<section class="hero"><div class="eyebrow">Opportunity Finder</div><h1>Opportunities</h1>
    <p class="muted">Curated starting points with official sources. Deadlines shown are planning markers — always verify eligibility, fees and exact dates at the source before applying. Never pay to apply.</p></section>
  <div class="chips">${types.map(t => `<button class="chip" data-opp-filter="${esc(t)}" style="${oppFilter === t ? 'border-color:var(--accent);color:var(--text)' : ''}">${esc(t)}</button>`).join('')}</div>
  <div class="grid">${oppCache === null ? '<div class="card span12"><p class="muted">Loading opportunities…</p></div>' : list.map(o => {
    const saved = state.savedOpps.includes(o.id), d = daysUntil(o.deadline);
    return `<div class="card span6"><span class="tag ok">${esc(o.type)}</span><span class="tag">${esc(o.org)}</span><span class="tag ${d < 30 ? 'warn' : ''}">verify by ${fmtDate(o.deadline)}</span>
      <h2 style="margin-top:8px">${esc(o.title)}</h2><p class="muted small">${esc(o.note)}</p>
      <div>${o.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      <div class="actions" style="margin-top:14px"><a class="btn sm primary" href="${esc(o.source)}" target="_blank" rel="noopener">Official source ↗</a>
      <button class="btn sm" data-opp-save="${o.id}">${saved ? '★ Saved' : '☆ Save'}</button>
      <button class="btn sm" data-opp-task="${o.id}">Add deadline task</button></div></div>`;
  }).join('') || '<div class="card span12"><div class="empty">No opportunities in this category.</div></div>'}</div>`;
}
function viewSettings() {
  return `<section class="hero"><div class="eyebrow">Settings</div><h1>Your LIFEOS, your rules</h1>
    <p class="muted">Data lives in this browser (localStorage). Export it, clear demo data, or delete everything — no account needed for this build.</p></section>
  <div class="grid"><div class="card span6"><h2>Profile</h2>
    <form id="profileForm" class="form"><label class="full">Your name<input name="name" value="${esc(state.name)}" required></label>
    <label class="full">Theme<select name="theme"><option value="dark" ${state.theme === 'dark' ? 'selected' : ''}>Dark</option><option value="light" ${state.theme === 'light' ? 'selected' : ''}>Light</option></select></label>
    <button class="btn primary full">Save profile</button></form></div>
  <div class="card span6"><h2>Data controls</h2><div class="list">
    <div class="row"><div class="grow"><div class="title">Export my data</div><div class="meta">Download everything as JSON (vault PIN hash excluded).</div></div><button class="btn sm" id="exportBtn">Export</button></div>
    <div class="row"><div class="grow"><div class="title">Clear demo data</div><div class="meta">Remove demo tasks, documents, expenses and family seed.</div></div><button class="btn sm" id="clearDemoBtn">Clear demo</button></div>
    <div class="row"><div class="grow"><div class="title">Reset demo</div><div class="meta">Restore the labelled demo seed.</div></div><button class="btn sm" id="resetDemoBtn">Reset</button></div>
    <div class="row"><div class="grow"><div class="title">Delete everything</div><div class="meta">Erase all LIFEOS data from this browser.</div></div><button class="btn sm danger" id="wipeBtn">Delete all</button></div>
  </div>
  <h3 style="margin-top:20px">Install</h3><p class="muted small">LIFEOS is a PWA: use your browser's “Install app / Add to Home Screen”. A native App Store release needs an Apple Developer account and a wrapped/native build — see README.</p></div></div>`;
}

function render() {
  renderNav();
  const views = { overview: viewOverview, assistant: viewAssistant, documents: viewDocuments, tasks: viewTasks, finance: viewFinance, vault: viewVault, family: viewFamily, opportunities: viewOpportunities, settings: viewSettings, games: viewGames, schedule: viewSchedule };
  $('#view').innerHTML = views[view]();
  bindTaskActions(); bindGameActions();
  const hero = $('#heroAsk'); if (hero) hero.onsubmit = e => { e.preventDefault(); const v = $('#heroInput').value.trim(); if (v) { view = 'assistant'; askAI(v); } };
  const chatForm = $('#chatForm'); if (chatForm) { const chat = $('#chat'); chat.scrollTop = chat.scrollHeight;
    chatForm.onsubmit = e => { e.preventDefault(); const v = $('#chatInput').value.trim(); if (v) askAI(v); };
    document.querySelectorAll('[data-chip]').forEach(c => c.onclick = () => askAI(c.dataset.chip));
    $('#clearChat').onclick = () => { state.chat = [{ role: 'ai', text: 'Conversation cleared. How can I help?' }]; save(); render(); }; }
  const docSearch = $('#docSearchForm'); if (docSearch) docSearch.onsubmit = e => { e.preventDefault(); docQuery = $('#docSearch').value; render(); };
  const docForm = $('#docForm'); if (docForm) docForm.onsubmit = async e => {
    e.preventDefault();
    const file = $('#docFile').files[0], pasted = $('#docText').value.trim();
    let name, text = '', size;
    if (pasted) { name = $('#docName').value.trim() || 'Pasted document'; text = pasted; size = new Blob([text]).size; }
    else if (file) { name = file.name; size = file.size;
      if (/text|json|csv|markdown/.test(file.type) || /\.(txt|md|csv|json)$/i.test(file.name)) text = (await file.text()).slice(0, 200000); }
    else return toast('Choose a file or paste text');
    const { dates, amounts } = extract(name + ' ' + text);
    const summary = text ? text.replace(/\s+/g, ' ').slice(0, 220) + (text.length > 220 ? '…' : '') : 'Metadata-only document in this build (PDF/image contents are not read or uploaded). Add dates via “Create reminder”.';
    state.docs.unshift({ id: uid(), name, category: categorize(name, text), size, added: todayISO(), summary, dates, amounts, text: text.slice(0, 20000) });
    award(20,5,'Document analysed'); save(); render(); toast('Document analysed ✓ ' + dates.length + ' date(s), ' + amounts.length + ' amount(s) found');
  };
  document.querySelectorAll('[data-doc-del]').forEach(b => b.onclick = () => { state.docs = state.docs.filter(d => d.id !== b.dataset.docDel); save(); render(); toast('Document deleted'); });
  document.querySelectorAll('[data-doc-task]').forEach(b => b.onclick = () => {
    const d = state.docs.find(x => x.id === b.dataset.docTask); if (!d) return;
    state.tasks.push({ id: uid(), title: 'Review document: ' + d.name, due: d.dates[0] || todayISO(3), priority: 'medium', category: 'Personal', assignee: 'Me', done: false, notes: d.summary.slice(0, 120) });
    save(); view = 'tasks'; render(); toast('Reminder created from document ✓');
  });
  document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { taskFilter = b.dataset.filter; render(); });
  const taskForm = $('#taskForm'); if (taskForm) taskForm.onsubmit = e => { e.preventDefault(); const f = new FormData(taskForm);
    state.tasks.push({ id: uid(), title: f.get('title'), due: f.get('due'), time: f.get('time'), priority: f.get('priority'), category: f.get('category'), assignee: f.get('assignee'), notes: f.get('notes'), done: false });
    save(); render(); toast('Task added ✓'); };
  const expForm = $('#expForm'); if (expForm) expForm.onsubmit = e => { e.preventDefault(); const f = new FormData(expForm);
    state.expenses.push({ id: uid(), name: f.get('name'), amount: Number(f.get('amount')), date: f.get('date'), category: f.get('category'), recurring: !!f.get('recurring') });
    save(); render(); toast('Expense logged ✓'); };
  document.querySelectorAll('[data-exp-del]').forEach(b => b.onclick = () => { state.expenses = state.expenses.filter(x => x.id !== b.dataset.expDel); save(); render(); toast('Expense deleted'); });
  const pinForm = $('#pinForm'); if (pinForm) pinForm.onsubmit = async e => { e.preventDefault();
    state.vault.pinHash = await hashPin(new FormData(pinForm).get('pin'));
    state.vault.log.push(new Date().toLocaleString('en-IN') + ' — Vault created'); vaultUnlocked = true; save(); render(); toast('Vault created 🔒'); };
  const unlockForm = $('#unlockForm'); if (unlockForm) unlockForm.onsubmit = async e => { e.preventDefault();
    if (await hashPin(new FormData(unlockForm).get('pin')) === state.vault.pinHash) {
      vaultUnlocked = true; state.vault.log.push(new Date().toLocaleString('en-IN') + ' — Vault unlocked'); save(); render(); toast('Vault unlocked');
    } else toast('Wrong PIN'); };
  const lockBtn = $('#lockBtn'); if (lockBtn) lockBtn.onclick = () => { vaultUnlocked = false; state.vault.log.push(new Date().toLocaleString('en-IN') + ' — Vault locked'); save(); render(); };
  const vaultForm = $('#vaultForm'); if (vaultForm) vaultForm.onsubmit = e => { e.preventDefault(); state.vault.info = new FormData(vaultForm).get('info'); save(); toast('Emergency info saved'); };
  const contactForm = $('#contactForm'); if (contactForm) contactForm.onsubmit = e => { e.preventDefault(); const f = new FormData(contactForm);
    state.vault.contacts.push({ id: uid(), name: f.get('name'), relation: f.get('relation'), phone: f.get('phone') }); save(); render(); toast('Trusted contact added'); };
  document.querySelectorAll('[data-contact-del]').forEach(b => b.onclick = () => { state.vault.contacts = state.vault.contacts.filter(c => c.id !== b.dataset.contactDel); save(); render(); });
  const famForm = $('#famForm'); if (famForm) famForm.onsubmit = e => { e.preventDefault(); const f = new FormData(famForm);
    state.family.push({ id: uid(), name: f.get('name'), relation: f.get('relation'), phone: f.get('phone') }); save(); render(); toast('Family member added'); };
  document.querySelectorAll('[data-fam-del]').forEach(b => b.onclick = () => { state.family = state.family.filter(f => f.id !== b.dataset.famDel); save(); render(); });
  const famTaskForm = $('#famTaskForm'); if (famTaskForm) famTaskForm.onsubmit = e => { e.preventDefault(); const f = new FormData(famTaskForm);
    state.tasks.push({ id: uid(), title: f.get('title'), due: f.get('due'), priority: 'medium', category: 'Family', assignee: f.get('assignee'), notes: '', done: false });
    save(); render(); toast('Family task assigned ✓'); };
  document.querySelectorAll('[data-opp-filter]').forEach(b => b.onclick = () => { oppFilter = b.dataset.oppFilter; render(); });
  document.querySelectorAll('[data-opp-save]').forEach(b => b.onclick = () => { const id = b.dataset.oppSave;
    state.savedOpps = state.savedOpps.includes(id) ? state.savedOpps.filter(x => x !== id) : [...state.savedOpps, id]; save(); render(); });
  document.querySelectorAll('[data-opp-task]').forEach(b => b.onclick = () => { const o = (oppCache || []).find(x => x.id === b.dataset.oppTask); if (!o) return;
    state.tasks.push({ id: uid(), title: 'Verify & apply: ' + o.title, due: o.deadline, priority: 'high', category: 'Career', assignee: 'Me', done: false, notes: 'Official source: ' + o.source });
    save(); view = 'tasks'; render(); toast('Deadline task added ✓'); });
  if (view === 'opportunities' && oppCache === null) {
    fetch('/api/opportunities').then(r => r.json()).then(d => { oppCache = d.opportunities; if (view === 'opportunities') render(); })
      .catch(() => { oppCache = []; if (view === 'opportunities') render(); toast('Could not load opportunities'); });
  }
  const profileForm = $('#profileForm'); if (profileForm) profileForm.onsubmit = e => { e.preventDefault(); const f = new FormData(profileForm);
    state.name = f.get('name'); state.theme = f.get('theme'); save(); render(); toast('Profile saved'); };
  const exportBtn = $('#exportBtn'); if (exportBtn) exportBtn.onclick = () => {
    const copy = JSON.parse(JSON.stringify(state)); delete copy.vault.pinHash;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' }));
    a.download = 'lifeos-export.json'; a.click(); URL.revokeObjectURL(a.href); toast('Export downloaded'); };
  const clearDemoBtn = $('#clearDemoBtn'); if (clearDemoBtn) clearDemoBtn.onclick = () => {
    state.tasks = state.tasks.filter(t => !t.title.startsWith('Demo:'));
    state.docs = state.docs.filter(d => !d.name.startsWith('Demo'));
    state.expenses = state.expenses.filter(e => !e.name.startsWith('Demo:'));
    state.family = state.family.filter(f => !f.name.startsWith('Demo:')); if(state.game){state.game.habits=state.game.habits.filter(h=>!h.name.startsWith('Demo:'));state.game.board=state.game.board.filter(r=>!r.name.startsWith('Demo rival'));}
    state.demo = false; save(); render(); toast('Demo data cleared — this is now your LIFEOS'); };
  const resetDemoBtn = $('#resetDemoBtn'); if (resetDemoBtn) resetDemoBtn.onclick = () => { const theme = state.theme; state = seed(); state.theme = theme; vaultUnlocked = false; save(); render(); toast('Demo restored'); };
  const wipeBtn = $('#wipeBtn'); if (wipeBtn) wipeBtn.onclick = () => {
    if (!confirm('Delete ALL LIFEOS data from this browser? This cannot be undone.')) return;
    localStorage.removeItem('lifeos-v1'); state = seed(); state.demo = false; state.tasks = []; state.docs = []; state.expenses = []; state.family = []; state.chat = [{ role: 'ai', text: 'Fresh start. Add a task, upload a document, or ask me for help.' }];
    vaultUnlocked = false; save(); render(); toast('All data deleted'); };
}

/* ---------- LIFEOS Gamification: XP, quests, games, schedule ---------- */
function defaultGame(){ return { xp:120, coins:40, streak:1, lastActive:todayISO(), achievements:[], claims:{}, habits:[{id:uid(),name:'Demo: Morning planning',icon:'🌅',dates:[]},{id:uid(),name:'Demo: 20-min learning',icon:'📚',dates:[]}], scores:{focus:0,memory:0,reaction:0,typing:0}, board:[{name:'Demo rival · Nova',xp:420},{name:'Demo rival · Kai',xp:260},{name:'Demo rival · Zara',xp:180}], log:[{date:todayISO(-2),xp:35,why:'Demo activity'},{date:todayISO(-1),xp:55,why:'Demo activity'},{date:todayISO(),xp:30,why:'Daily check-in'}] }; }
function ensureGame(){ if(!state.game) state.game=defaultGame(); const g=state.game;
  ['achievements','habits','board','log'].forEach(k=>{if(!Array.isArray(g[k]))g[k]=[]});
  if(!g.claims)g.claims={}; if(!g.scores)g.scores={focus:0,memory:0,reaction:0,typing:0};
  const today=todayISO(); if(g.lastActive!==today){ const y=todayISO(-1); g.streak=(g.lastActive===y)?(g.streak||0)+1:1; g.lastActive=today; }
  return g; }
ensureGame();
function levelOf(xp){ return Math.floor(Math.sqrt((xp||0)/100))+1; }
function levelProgress(xp){ const l=levelOf(xp), cur=Math.pow(l-1,2)*100, next=Math.pow(l,2)*100; return {level:l,cur,next,pct:Math.min(100,Math.round((xp-cur)/(next-cur)*100)),toNext:next-xp}; }
const ACHIEVEMENTS=[
 ['first-task','🎯','First Strike','Complete your first task',()=>state.tasks.some(t=>t.done)],
 ['task-5','⚔️','Quest Runner','Complete 5 tasks',()=>state.tasks.filter(t=>t.done).length>=5],
 ['level-3','🚀','Rising Star','Reach Level 3',()=>levelOf(state.game.xp)>=3],
 ['coins-100','🪙','Coin Collector','Hold 100 coins',()=>state.game.coins>=100],
 ['focus-1','🧠','Deep Focus','Finish a Focus session',()=>state.game.scores.focus>0],
 ['memory-1','🃏','Memory Master','Win Memory Match',()=>state.game.scores.memory>0],
 ['reflex','⚡','Lightning Reflex','Reaction under 350ms',()=>state.game.scores.reaction>0&&state.game.scores.reaction<350],
 ['typing','⌨️','Keyboard Ninja','Typing 25+ WPM',()=>state.game.scores.typing>=25],
 ['habit-3','🔥','Habit Builder','Check habits 3 times',()=>state.game.habits.reduce((a,h)=>a+h.dates.length,0)>=3],
 ['streak-3','📅','On Fire','3-day streak',()=>state.game.streak>=3],
 ['doc-1','📄','Document Sage','Store 2 documents',()=>state.docs.length>=2],
 ['saver','💰','Money Watcher','Log 5 expenses',()=>state.expenses.length>=5]
];
function checkAchievements(){ const g=ensureGame(); ACHIEVEMENTS.forEach(([id,icon,name])=>{ const fn=ACHIEVEMENTS.find(a=>a[0]===id)[4]; if(fn()&&!g.achievements.includes(id)){ g.achievements.push(id); g.xp+=25; g.coins+=10; setTimeout(()=>toast(`🏆 Achievement unlocked: ${icon} ${name} +25 XP`),350); confetti(); } }); }
function confetti(){ const wrap=document.createElement('div'); wrap.className='confetti'; wrap.innerHTML=Array.from({length:36},(_,i)=>`<i style="left:${Math.random()*100}%;background:hsl(${Math.random()*360} 90% 65%);animation-delay:${Math.random()*.25}s;transform:rotate(${Math.random()*360}deg)"></i>`).join(''); document.body.appendChild(wrap); setTimeout(()=>wrap.remove(),2200); }
function award(xp,coins,why){ const g=ensureGame(), before=levelOf(g.xp); g.xp+=xp; g.coins+=coins; g.log.push({date:todayISO(),xp,why}); if(g.log.length>120)g.log=g.log.slice(-120); checkAchievements(); toast(`+${xp} XP · +${coins} 🪙 ${why}`); confetti(); if(levelOf(g.xp)>before) setTimeout(()=>toast(`🎉 LEVEL UP! You are now Level ${levelOf(g.xp)}`),500); }
function ring(pct,label,sub){ const r=34,c=2*Math.PI*r; return `<div class="ring-wrap"><svg class="ring" viewBox="0 0 84 84"><circle cx="42" cy="42" r="${r}" class="ring-bg"/><circle cx="42" cy="42" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c*(1-Math.min(100,pct)/100)}"/></svg><div class="ring-center"><strong>${label}</strong><span>${sub}</span></div></div>`; }
function weekChart(){ const g=ensureGame(), days=[...Array(7)].map((_,i)=>todayISO(i-6)); const vals=days.map(d=>g.log.filter(x=>x.date===d).reduce((a,x)=>a+x.xp,0)); const max=Math.max(10,...vals);
 return `<div class="xp-chart">${days.map((d,i)=>`<div class="xp-col"><span>${vals[i]}</span><i style="height:${Math.max(6,vals[i]/max*92)}px"></i><small>${'SMTWTFS'[new Date(d+'T00:00:00').getDay()]}</small></div>`).join('')}</div>`; }
function quests(){ const doneToday=state.tasks.filter(t=>t.done&&t.doneAt===todayISO()).length;
 const doneWeek=state.tasks.filter(t=>t.done&&t.doneAt&&daysUntil(t.doneAt)>=-6).length;
 const habitsToday=ensureGame().habits.filter(h=>h.dates.includes(todayISO())).length;
 const wk=todayISO().slice(0,4)+'-W'+Math.ceil((new Date()-new Date(new Date().getFullYear(),0,1))/6048e5);
 return [
  {id:'d-task-'+todayISO(),type:'Daily',icon:'🎯',title:'Complete 1 task today',prog:Math.min(1,doneToday),goal:1,xp:30,coins:10},
  {id:'d-habit-'+todayISO(),type:'Daily',icon:'🔥',title:'Check in 1 habit',prog:Math.min(1,habitsToday),goal:1,xp:20,coins:8},
  {id:'d-focus-'+todayISO(),type:'Daily',icon:'🧠',title:'Play any mini-game',prog:ensureGame().log.some(x=>x.date===todayISO()&&/Focus|Memory|Reaction|Typing/.test(x.why))?1:0,goal:1,xp:25,coins:10},
  {id:'w-task-'+wk,type:'Weekly',icon:'⚔️',title:'Complete 3 tasks this week',prog:Math.min(3,doneWeek),goal:3,xp:90,coins:35},
  {id:'w-habit-'+wk,type:'Weekly',icon:'🌱',title:'5 habit check-ins this week',prog:Math.min(5,ensureGame().habits.reduce((a,h)=>a+h.dates.filter(d=>daysUntil(d)>=-6).length,0)),goal:5,xp:80,coins:30}
 ]; }
function questHTML(q){ const claimed=ensureGame().claims[q.id], ready=q.prog>=q.goal&&!claimed;
 return `<div class="quest ${claimed?'claimed':''}"><div class="quest-ic">${q.icon}</div><div class="grow"><div class="title">${q.title} <span class="tag">${q.type}</span></div>
 <div class="progress"><i style="width:${q.prog/q.goal*100}%"></i></div><div class="meta">${q.prog}/${q.goal} · Reward +${q.xp} XP · +${q.coins} 🪙</div></div>
 <button class="btn sm ${ready?'primary':''}" data-claim="${q.id}" ${ready?'':'disabled'}>${claimed?'Claimed ✓':ready?'Claim':'Locked'}</button></div>`; }
function gameHeroHTML(){ const g=ensureGame(), lp=levelProgress(g.xp), qs=quests(), daily=qs.filter(q=>q.type==='Daily'), dp=Math.round(daily.reduce((a,q)=>a+q.prog/q.goal,0)/daily.length*100);
 return `<section class="game-hero glass"><div class="gh-left">${ring(lp.pct,'Lv '+lp.level,lp.toNext+' XP to next')}
 <div><div class="eyebrow">Player HUD · ${esc(state.name)}</div><h2 class="gh-title">Level ${lp.level} Life Operator</h2>
 <div class="progress big"><i style="width:${lp.pct}%"></i></div><p class="muted small">${g.xp} XP total · ${lp.pct}% to Level ${lp.level+1}</p>
 <div class="hud-row"><span>🔥 ${g.streak}-day streak</span><span>🪙 ${g.coins} coins</span><span>🏆 ${g.achievements.length}/${ACHIEVEMENTS.length} badges</span></div></div></div>
 <div class="gh-mid"><h3>Daily quests ${dp}%</h3>${daily.map(questHTML).join('')}</div>
 <div class="gh-right"><h3>XP this week</h3>${weekChart()}<button class="btn primary" data-goto="games">🎮 Play & earn XP</button></div></section>`; }
function leaderboardHTML(){ const g=ensureGame(); const rows=[...g.board,{name:state.name+' (You)',xp:g.xp,you:true}].sort((a,b)=>b.xp-a.xp);
 return `<div class="list">${rows.map((r,i)=>`<div class="row ${r.you?'you-row':''}"><div class="rank">${['🥇','🥈','🥉'][i]||'#'+(i+1)}</div><div class="grow"><div class="title">${esc(r.name)}</div><div class="meta">Level ${levelOf(r.xp)}</div></div><strong>${r.xp} XP</strong></div>`).join('')}</div><p class="muted small">Local leaderboard on this device. Demo rivals are labelled; your XP is real from your actions.</p>`; }
function achievementsHTML(){ const g=ensureGame(); return `<div class="badge-grid">${ACHIEVEMENTS.map(([id,icon,name,desc])=>{const un=g.achievements.includes(id);return `<div class="badge-card ${un?'unlocked':''}" title="${esc(desc)}"><div class="badge-ic">${un?icon:'🔒'}</div><strong>${name}</strong><span>${desc}</span></div>`}).join('')}</div>`; }

/* mini-game runtime state (not persisted except scores) */
let focusTimer=null, focusLeft=60, focusTotal=60, focusRunning=false;
let mem={cards:[],open:[],matched:0,moves:0,started:0};
let react={state:'idle',t0:0,timeout:null};
const TYPE_SENTENCES=['Never forget an important thing and never lose control of your life','Small daily wins compound into a powerful life operating system','Focus deeply finish the quest and claim your experience points'];
let typeState={text:TYPE_SENTENCES[0],start:0,done:false};
function shuffle(a){return a.sort(()=>Math.random()-.5)}
function newMemory(){ const icons=['🚀','🧠','🎯','🔥','💎','🌙','⚡','🎮']; mem={cards:shuffle([...icons,...icons].map((ic,i)=>({id:i,ic,up:false,done:false}))),open:[],matched:0,moves:0,started:Date.now()}; }
newMemory();
function viewGames(){ const g=ensureGame(), lp=levelProgress(g.xp);
 return `<section class="hero game-banner"><div class="eyebrow">Quests & Games</div><h1>Play your life. Level up daily. 🎮</h1>
 <p class="muted">Complete real tasks, habits and focus sessions to earn XP and coins. Every game below is playable and awards real progress.</p>
 <div class="hud-row"><span>⚡ ${g.xp} XP</span><span>🪙 ${g.coins}</span><span>🔥 ${g.streak}-day streak</span><span>🏆 ${g.achievements.length} badges</span></div>
 <div class="progress big" style="margin-top:14px"><i style="width:${lp.pct}%"></i></div><p class="muted small">Level ${lp.level} · ${lp.toNext} XP to Level ${lp.level+1}</p></section>
 <div class="grid">
 <div class="card span8 glass"><h2>🗺️ Quests</h2><p class="muted small">Auto-generated from your real tasks, habits and games.</p><div class="list">${quests().map(questHTML).join('')}</div></div>
 <div class="card span4 glass"><h2>🏆 Local Leaderboard</h2>${leaderboardHTML()}</div>

 <div class="card span6 glass game-card"><h2>🧠 Focus Timer</h2><p class="muted small">Pomodoro quest. Finish to earn XP. Best sessions: ${g.scores.focus||0}</p>
  <div class="focus-wrap">${ring(focusTotal?Math.round((1-focusLeft/focusTotal)*100):0,Math.floor(focusLeft/60)+':'+String(focusLeft%60).padStart(2,'0'),focusRunning?'focusing…':'ready')}
  <div><div class="chips">${[1,5,25].map(m=>`<button class="chip" data-focus-min="${m}">${m} min</button>`).join('')}</div>
  <div class="actions"><button class="btn primary" id="focusStart">${focusRunning?'Pause':'Start focus'}</button><button class="btn" id="focusReset">Reset</button></div>
  <p class="muted small">Reward: 20 XP per minute completed.</p></div></div></div>

 <div class="card span6 glass game-card"><h2>🃏 Memory Match</h2><p class="muted small">Match 8 pairs. Moves: <strong id="memMoves">${mem.moves}</strong> · Matched: ${mem.matched}/8 ${g.scores.memory?`· Best win moves: ${g.scores.memory}`:''}</p>
  <div class="memory-grid">${mem.cards.map((c,i)=>`<button class="mem-card ${c.up||c.done?'up':''} ${c.done?'done':''}" data-mem="${i}" aria-label="Memory card ${i+1}">${c.up||c.done?c.ic:'✦'}</button>`).join('')}</div>
  <button class="btn" id="memRestart" style="margin-top:12px">Shuffle & restart</button></div>

 <div class="card span6 glass game-card"><h2>⚡ Reaction Challenge</h2><p class="muted small">Wait for green, then click as fast as you can. ${g.scores.reaction?`Best: ${g.scores.reaction}ms`:''}</p>
  <button id="reactBox" class="react-box ${react.state}">${react.state==='waiting'?'Wait for green…':react.state==='ready'?'CLICK!':'Click to start'}</button></div>

 <div class="card span6 glass game-card"><h2>⌨️ Typing Challenge</h2><p class="muted small">Type the sentence exactly. ${g.scores.typing?`Best: ${g.scores.typing} WPM`:''}</p>
  <p class="type-text">${esc(typeState.text)}</p>
  <input id="typeInput" placeholder="Start typing here…" autocomplete="off" value="">
  <div class="actions" style="margin-top:10px"><button class="btn" id="typeNew">New sentence</button><span class="muted small" id="typeResult"></span></div></div>

 <div class="card span8 glass"><h2>🌱 Habit Streak Game</h2><p class="muted small">Check in daily. Each habit awards XP once per day.</p>
  <form id="habitForm" class="ask"><input name="name" required placeholder="New habit e.g. Read 10 pages"><button class="btn primary">Add habit</button></form>
  <div class="list">${g.habits.map(h=>{const done=h.dates.includes(todayISO());let streak=0;for(let i=done?0:1;;i++){if(h.dates.includes(todayISO(-i)))streak++;else break;}
   return `<div class="row"><div class="quest-ic">${esc(h.icon||'🌱')}</div><div class="grow"><div class="title">${esc(h.name)}</div><div class="meta">🔥 ${streak}-day streak · ${h.dates.length} total check-ins</div>
   <div class="progress"><i style="width:${Math.min(100,streak/7*100)}%"></i></div></div>
   <button class="btn sm ${done?'':'primary'}" data-habit="${h.id}" ${done?'disabled':''}>${done?'Done today ✓':'Check in +15 XP'}</button>
   <button class="btn sm danger" data-habit-del="${h.id}">Delete</button></div>`}).join('')||'<div class="empty">Add your first habit.</div>'}</div></div>
 <div class="card span4 glass"><h2>📈 XP This Week</h2>${weekChart()}<h3 style="margin-top:16px">Recent rewards</h3><div class="list">${[...g.log].slice(-5).reverse().map(x=>`<div class="row"><div class="grow"><div class="title">+${x.xp} XP</div><div class="meta">${esc(x.why)} · ${fmtDate(x.date)}</div></div></div>`).join('')}</div></div>
 <div class="card span12 glass"><h2>🏅 Achievements</h2>${achievementsHTML()}</div>
 </div>`; }
function viewSchedule(){ const today=todayISO(); const todays=sortedTasks(state.tasks.filter(t=>t.due===today||(!t.done&&t.due&&daysUntil(t.due)<0)));
 const upcoming=sortedTasks(openTasks().filter(t=>t.due&&daysUntil(t.due)>0&&daysUntil(t.due)<=7));
 const nowH=new Date().getHours();
 const slots=[6,8,10,12,14,16,18,20,22].map(h=>{ const items=todays.filter(t=>{const th=t.time?Number(t.time.slice(0,2)):9;return th>=h&&th<h+2;});
  return `<div class="slot ${h<=nowH&&nowH<h+2?'now':''}"><div class="slot-time">${String(h).padStart(2,'0')}:00${h<=nowH&&nowH<h+2?'<span>NOW</span>':''}</div><div class="slot-body">${items.map(taskRow).join('')||'<p class="muted small">Free block — focus, rest, or play a quest.</p>'}</div></div>`}).join('');
 return `<section class="hero game-banner"><div class="eyebrow">Schedule · ${new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</div><h1>Today's timeline ◷</h1>
 <p class="muted">Your day as a quest map. Complete blocks to earn XP. Add times when creating tasks for precise placement.</p></section>
 <div class="grid"><div class="card span8 glass"><h2>Timeline</h2><div class="timeline">${slots}</div></div>
 <div class="card span4 glass">${calendarHTML()}<h3 style="margin-top:18px">Next 7 days</h3><div class="list">${upcoming.map(taskRow).join('')||'<div class="empty">Nothing due in the next 7 days.</div>'}</div></div></div>`; }
function bindGameActions(){
 document.querySelectorAll('[data-goto]').forEach(b=>b.onclick=()=>{view=b.dataset.goto;render();});
 document.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>{ const q=quests().find(x=>x.id===b.dataset.claim); if(!q||ensureGame().claims[q.id]||q.prog<q.goal)return; ensureGame().claims[q.id]=todayISO(); award(q.xp,q.coins,'Quest: '+q.title); save(); render(); });
 const fs=$('#focusStart'); if(fs) fs.onclick=()=>{ if(focusRunning){clearInterval(focusTimer);focusRunning=false;render();return;}
   focusRunning=true; render(); focusTimer=setInterval(()=>{ focusLeft--; const el=document.querySelector('.focus-wrap .ring-center strong'); if(el)el.textContent=Math.floor(Math.max(0,focusLeft)/60)+':'+String(Math.max(0,focusLeft)%60).padStart(2,'0');
     if(focusLeft<=0){ clearInterval(focusTimer); focusRunning=false; const mins=Math.max(1,Math.round(focusTotal/60)); ensureGame().scores.focus=(ensureGame().scores.focus||0)+1; award(mins*20,mins*5,'Focus session complete'); focusLeft=focusTotal; save(); render(); } },1000); };
 const fr=$('#focusReset'); if(fr) fr.onclick=()=>{clearInterval(focusTimer);focusRunning=false;focusLeft=focusTotal;render();};
 document.querySelectorAll('[data-focus-min]').forEach(b=>b.onclick=()=>{clearInterval(focusTimer);focusRunning=false;focusTotal=focusLeft=Number(b.dataset.focusMin)*60;render();});
 document.querySelectorAll('[data-mem]').forEach(b=>b.onclick=()=>{ const c=mem.cards[Number(b.dataset.mem)]; if(!c||c.up||c.done||mem.open.length>=2)return; c.up=true; mem.open.push(c);
   if(mem.open.length===2){ mem.moves++; const [a,b2]=mem.open; if(a.ic===b2.ic){a.done=b2.done=true;mem.matched++;mem.open=[]; if(mem.matched===8){ const secs=Math.round((Date.now()-mem.started)/1000); if(!ensureGame().scores.memory||mem.moves<ensureGame().scores.memory)ensureGame().scores.memory=mem.moves; award(Math.max(30,90-mem.moves*2),25,'Memory Match win in '+mem.moves+' moves · '+secs+'s'); save(); } }
     else setTimeout(()=>{a.up=b2.up=false;mem.open=[];if(view==='games')render();},650); }
   render(); });
 const mr=$('#memRestart'); if(mr) mr.onclick=()=>{newMemory();render();};
 const rb=$('#reactBox'); if(rb) rb.onclick=()=>{ if(react.state==='idle'||react.state==='done'){ react.state='waiting'; render(); react.timeout=setTimeout(()=>{react.state='ready';react.t0=performance.now(); if(view==='games')render();},900+Math.random()*2600); }
   else if(react.state==='waiting'){ clearTimeout(react.timeout); react.state='idle'; toast('Too soon! Wait for green.'); render(); }
   else if(react.state==='ready'){ const ms=Math.round(performance.now()-react.t0); react.state='done'; if(!ensureGame().scores.reaction||ms<ensureGame().scores.reaction)ensureGame().scores.reaction=ms; award(ms<300?40:ms<450?25:15,10,'Reaction '+ms+'ms'); save(); render(); setTimeout(()=>{react.state='idle';if(view==='games')render();},1200); } };
 const ti=$('#typeInput'); if(ti) ti.oninput=()=>{ if(!typeState.start&&ti.value)typeState.start=Date.now(); if(ti.value===typeState.text&&!typeState.done){ typeState.done=true; const mins=(Date.now()-typeState.start)/60000; const wpm=Math.max(1,Math.round((typeState.text.split(' ').length)/mins)); if(wpm>ensureGame().scores.typing)ensureGame().scores.typing=wpm; award(Math.min(60,15+wpm),15,'Typing '+wpm+' WPM'); save(); render(); } };
 const tn=$('#typeNew'); if(tn) tn.onclick=()=>{ typeState={text:TYPE_SENTENCES[Math.floor(Math.random()*TYPE_SENTENCES.length)],start:0,done:false}; render(); };
 const hf=$('#habitForm'); if(hf) hf.onsubmit=e=>{e.preventDefault(); const name=new FormData(hf).get('name'); ensureGame().habits.push({id:uid(),name,icon:'🌱',dates:[]}); save(); render(); toast('Habit added 🌱');};
 document.querySelectorAll('[data-habit]').forEach(b=>b.onclick=()=>{ const h=ensureGame().habits.find(x=>x.id===b.dataset.habit); if(!h||h.dates.includes(todayISO()))return; h.dates.push(todayISO()); award(15,5,'Habit: '+h.name); save(); render(); });
 document.querySelectorAll('[data-habit-del]').forEach(b=>b.onclick=()=>{ ensureGame().habits=ensureGame().habits.filter(x=>x.id!==b.dataset.habitDel); save(); render(); });
}

render();
