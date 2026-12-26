// Sade yönetici paneli
const $id = id => document.getElementById(id);
const make = (tag, cls, html) => Object.assign(document.createElement(tag), { className: cls, innerHTML: html || '' });
const CARD = 'p-4 rounded-2xl bg-white border border-slate-200';
document.head.insertAdjacentHTML('beforeend', '<style>#sec-dashboard>*:not(#today){display:none!important}</style>');

// Menü: üstten alta Bugün → Ayarlar
const navBtn = x => document.querySelector(`[data-nav="${x}"]`);
const menu = navBtn('dashboard').parentElement;
menu.classList.add('lp-menu');
[['dashboard', 'Bugün'], ['customers', 'Müşteriler'], ['calendar', 'Takvim'], ['accounting', 'Para'], ['packages', 'Paketler'], ['whatsapp', 'Ayarlar']].forEach(([x, label]) => {
    const b = navBtn(x);
    const span = [...b.querySelectorAll('span')].pop();
    if (span) span.textContent = label;
    else [...b.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).forEach(n => n.textContent = ' ' + label);
    menu.appendChild(b);
});
navBtn('notifications').style.display = 'none';

// Bildirim mantığı: önemliler kısa ertelenir
const SNOOZE = [[1, '1 saat'], [3, '3 saat'], [24, '1 gün'], [72, '3 gün'], [168, '1 hafta']];
const rank = n => n.level === 'urgent' || /^(unlock|info_clash|remind_event)/.test(n.action) ? 0 : /^remind_(review|anniv)/.test(n.action) ? 2 : 1;
const defaultHours = n => [1, 3, 24][rank(n)];
const sorted = () => [...notifications].sort((a, b) => rank(a) - rank(b));

async function answer(n, approved, hours) {
    const res = await apiFetch(`/api/notifications/${n.id}/respond`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approved, snooze_hours: hours || null })
    });
    if (!res.ok) return showToast('İşlem yapılamadı.', 'alert-circle');
    await loadStateFromBackend();
    renderNotifications();
    paintToday();
    if (!pop.classList.contains('hidden')) paintPop();
}
respondNotification = (id, approved) => {
    const n = notifications.find(x => x.id === id);
    return n && answer(n, approved, approved ? null : defaultHours(n));
};
async function sendNotif(n) {
    const res = await apiFetch(`/api/notifications/${n.id}/approve-whatsapp`, { method: 'POST' });
    const d = res.ok ? await res.json() : {};
    if (!d.whatsapp_web_url) return showToast('Telefon numarası yok veya gönderilemedi.', 'alert-circle');
    const c = customers.find(x => x.name === n.customer && x.phone === n.phone);
    const msg = messages.find(m => m.keys.some(k => n.action.startsWith(k)));
    await sendWa(c && msg && drafts[msg.keys[0]] ? getWhatsappLink(c.phone, applyWaVariables(drafts[msg.keys[0]], c)) : d.whatsapp_web_url);
    await loadStateFromBackend();
    paintToday();
    paintPop();
}
function notifRow(n) {
    const row = make('div', 'lp-note lp-rank' + rank(n),
        `<div><b>${escapeHtml(n.title)}</b><div class="text-slate-500">${escapeHtml(n.desc)}</div></div><div class="flex flex-wrap gap-2"></div>`);
    const bar = row.lastElementChild;
    const button = (label, cls, fn) => {
        const b = make('button', 'px-3 py-1.5 rounded-lg font-bold ' + cls);
        b.type = 'button';
        b.textContent = label;
        b.onclick = fn;
        bar.appendChild(b);
    };
    if (!n.action.startsWith('remind_')) button(n.action === 'unlock_selection' ? 'İzin ver' : n.action.startsWith('info_') ? 'Tamam' : 'Evet', 'bg-brand-600 text-white', () => answer(n, true));
    if (n.phone && !n.action.startsWith('info_')) button('WhatsApp gönder', 'bg-emerald-600 text-white', () => sendNotif(n));
    const select = make('select', 'rounded-lg border border-slate-200 bg-white px-2', SNOOZE.map(([h, t]) => `<option value="${h}" ${h === defaultHours(n) ? 'selected' : ''}>${t}</option>`).join(''));
    bar.appendChild(select);
    button('Ertele', 'border border-slate-300', () => answer(n, false, Number(select.value)));
    return row;
}

// Sağ üstte bildirim baloncuğu
const bell = document.querySelector('button[title^="Bildir"]');
const pop = make('div', 'lp-pop hidden');
document.body.appendChild(pop);
function paintPop() {
    pop.innerHTML = '';
    const all = make('button', 'w-full text-brand-600 font-bold py-1', 'Tümünü gör');
    all.onclick = () => { pop.classList.add('hidden'); setAdminSection('notifications'); };
    pop.append(...sorted().map(notifRow));
    if (!notifications.length) pop.append(make('div', 'text-center text-slate-400 py-3', 'Bildirim yok.'));
    pop.append(all);
}
bell.onclick = e => { e.stopPropagation(); paintPop(); pop.classList.toggle('hidden'); };
pop.onclick = e => e.stopPropagation();
document.addEventListener('click', () => pop.classList.add('hidden'));

// Bugün ekranı
const today = make('div', 'lp-today');
today.id = 'today';
$id('sec-dashboard').appendChild(today);
let onlineNow = [];
const COLUMNS = [
    ['📸 Seçimde', '#2563eb', ['Fotoğraflar yüklendi', 'Müşteri seçim yapıyor']],
    ['🎨 Düzenlemede', '#7c3aed', ['Seçim tamamlandı', 'Düzenleme yapılıyor']],
    ['👀 Tasarım onayında', '#ea580c', ['Tasarım onay bekliyor']],
    ['🖨️ Baskıda', '#db2777', ['Tasarım onaylandı', 'Baskıda'], 'Teslimata hazır', 'Hazır oldu →'],
    ['🎁 Teslime hazır', '#059669', ['Teslimata hazır'], 'Teslim edildi', 'Teslim edildi ✓']
];
async function moveStage(id, status) {
    const res = await apiFetch(`/api/customers/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    if (!res.ok) return showToast('Aşama değiştirilemedi.', 'alert-circle');
    await loadStateFromBackend();
    paintToday();
}
function paintToday() {
    if (today.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
    const todo = sorted();
    today.innerHTML = `<div class="lp-hero"><h2>Bugün ne yapmalıyım?</h2><p>${todo.length ? todo.length + ' iş seni bekliyor' : 'Bekleyen iş yok, her şey yolunda ✨'}</p>
        ${onlineNow.map(o => `<p>🟢 <b>${escapeHtml(o.name)}</b> · ${escapeHtml(o.doing)}</p>`).join('')}</div><div class="lp-todo"></div><div class="lp-cols"></div>`;
    today.children[1].append(...todo.slice(0, 5).map(notifRow));
    COLUMNS.forEach(([title, color, list, next, label]) => {
        const jobs = customers.filter(c => list.includes(c.status));
        const col = make('div', 'lp-col', `<b>${title}<span>${jobs.length}</span></b>`);
        col.style.setProperty('--c', color);
        jobs.forEach(c => {
            const card = make('div', 'lp-job', `<b>${escapeHtml(c.name)}</b><small>${list[0] === 'Fotoğraflar yüklendi' ? `${c.selectedCount}/${c.quota} seçildi` : escapeHtml(c.status)}</small>`);
            card.onclick = () => openCustomerDetail(c.id);
            if (next) {
                const b = make('button', '');
                b.type = 'button';
                b.textContent = label;
                b.onclick = e => { e.stopPropagation(); moveStage(c.id, next); };
                card.appendChild(b);
            }
            col.appendChild(card);
        });
        today.lastElementChild.appendChild(col);
    });
}
const _dashboard = renderDashboard;
renderDashboard = function () { _dashboard(); paintToday(); };
setInterval(async () => {
    if (!AUTH_TOKEN || AUTH_ROLE !== 'admin' || document.hidden || !today.offsetParent) return;
    const [live, list] = await Promise.all([apiFetch('/api/live'), apiFetch('/api/customers')]);
    if (live.ok) onlineNow = (await live.json()).online;
    if (list.ok) customers.splice(0, customers.length, ...(await list.json()).map(mapCustomerRow));
    paintToday();
}, 7000);

// Takvim filtresi
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const thisYear = new Date().getFullYear();
const filter = make('div', CARD + ' space-y-3 text-xs', `<div class="flex flex-wrap gap-2">
    ${[['day', 'Bugün'], ['week', 'Bu hafta'], ['month', 'Bu ay']].map(([k, t]) => `<button type="button" data-range="${k}" class="px-4 py-2 rounded-xl font-bold bg-slate-100">${t}</button>`).join('')}
    <select class="rounded-xl border border-slate-200 px-3">${[0, 1, 2, 3, 4, 5].map(i => `<option>${thisYear + i}</option>`).join('')}</select>
    <select class="rounded-xl border border-slate-200 px-3"><option value="">Tüm yıl</option>${MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select></div><div class="space-y-2"></div>`);
$id('sec-calendar').prepend(filter);
const [yearSel, monthSel] = filter.querySelectorAll('select');
let range = 'month';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function paintFilter() {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const match = {
        day: d => d === ymd(now),
        week: d => d >= ymd(monday) && d <= ymd(sunday),
        month: d => d.startsWith(ymd(now).slice(0, 7)),
        pick: d => d.startsWith(yearSel.value + (monthSel.value ? '-' + monthSel.value.padStart(2, '0') : ''))
    }[range];
    const list = customers.filter(c => c.date && match(c.date)).sort((a, b) => a.date.localeCompare(b.date));
    filter.querySelectorAll('[data-range]').forEach(b => b.className = 'px-4 py-2 rounded-xl font-bold ' + (b.dataset.range === range ? 'bg-brand-600 text-white' : 'bg-slate-100'));
    filter.lastElementChild.innerHTML = `<b>${list.length} çekim</b>` + list.map(c => `<div onclick="openCustomerDetail(${Number(c.id)})" class="flex justify-between gap-3 p-3 rounded-xl bg-slate-50 cursor-pointer"><b>${escapeHtml(c.name)}</b><span>${escapeHtml(c.date.split('-').reverse().join('.'))} · ${escapeHtml(c.time || '')}</span></div>`).join('');
}
filter.querySelectorAll('[data-range]').forEach(b => b.onclick = () => { range = b.dataset.range; paintFilter(); });
yearSel.onchange = monthSel.onchange = () => { range = 'pick'; paintFilter(); };
const _calendar = renderCalendar;
renderCalendar = function () { _calendar(); paintFilter(); };

// Ayarlar: tek mesaj listesi (hepsi WhatsApp'a bağlı) ve alt sekmeler
const messages = [
    { label: '📸 Fotoğraflar yüklendi', keys: ['gallery_ready'] },
    { label: '⏳ Seçim hatırlatması', keys: ['reminder_selection', 'remind_select'] },
    { label: '🔑 Seçim izni', keys: ['unlock_selection'] },
    { label: '🎨 Düzenlemeye geçiş', keys: ['confirm_editing'] },
    { label: '👀 Tasarım onayı', keys: ['design_ready', 'remind_design'] },
    { label: '🖨️ Baskı', keys: ['confirm_printing'] },
    { label: '🎁 Teslim', keys: ['confirm_delivered'] },
    { label: '💳 Ödeme hatırlatması', keys: ['payment_reminder', 'remind_pay'] },
    { label: '📅 Yarın çekim', keys: ['remind_event'] },
    { label: '⭐ Yorum isteği', keys: ['remind_review'] },
    { label: '💐 Yıl dönümü', keys: ['remind_anniv'] }
];
let myVars = {};
let drafts = {};
let current = 0;
const msgCard = make('div', 'lp-card', `<h3>💬 WhatsApp mesajları</h3><div class="lp-msg"><div class="lp-list"></div><div class="lp-edit">
    <div class="lp-chips"></div><textarea rows="7"></textarea>
    <label>Kendi değişkenlerin (her satıra ad=değer, ör. iban=TR..)</label><textarea rows="3"></textarea>
    <button type="button" class="lp-save">Hepsini kaydet</button></div></div>`);
const list = msgCard.querySelector('.lp-list');
const [textBox, varsBox] = msgCard.querySelectorAll('textarea');
function paintMessages() {
    list.replaceChildren(...messages.map((m, i) => {
        const b = make('button', i === current ? 'on' : '');
        b.type = 'button';
        b.textContent = m.label;
        b.onclick = () => { current = i; paintMessages(); };
        return b;
    }));
    textBox.value = drafts[messages[current].keys[0]] || '';
    const names = ['musteri', 'tarih', 'saat', 'mekan', 'kalan', 'link', 'pin', 'kota', 'secilen', 'yorum', ...Object.keys(myVars)];
    msgCard.querySelector('.lp-chips').replaceChildren(...names.map(n => {
        const b = make('button', '');
        b.type = 'button';
        b.textContent = `{${n}}`;
        b.onclick = () => { textBox.setRangeText(`{${n}}`, textBox.selectionStart, textBox.selectionEnd, 'end'); textBox.oninput(); textBox.focus(); };
        return b;
    }));
}
textBox.oninput = () => messages[current].keys.forEach(k => drafts[k] = textBox.value);
function parseVars() {
    return Object.fromEntries(varsBox.value.split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim().replace(/[{}]/g, ''), l.slice(l.indexOf('=') + 1).trim()]));
}
async function loadMessages() {
    const res = await apiFetch('/api/wa/settings');
    if (!res.ok) return;
    const d = await res.json();
    const local = getWaTemplates();
    myVars = d.variables;
    drafts = { ...d.templates };
    messages.forEach(m => {
        const main = m.keys[0];
        if (!d.templates[main] && local[main]) m.keys.forEach(k => drafts[k] = local[main].text);
    });
    storeLocal();
    varsBox.value = Object.entries(myVars).map(([k, v]) => `${k}=${v}`).join('\n');
    paintMessages();
}
function storeLocal() {
    const t = getWaTemplates();
    Object.keys(t).forEach(k => { if (drafts[k]) t[k] = { ...t[k], text: drafts[k] }; });
    localStorage.setItem(WA_TEMPLATES_STORAGE_KEY, JSON.stringify(t));
}
msgCard.querySelector('.lp-save').onclick = async () => {
    myVars = parseVars();
    const res = await apiFetch('/api/wa/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ templates: drafts, variables: myVars }) });
    if (res.ok) { storeLocal(); paintMessages(); }
    showToast(res.ok ? 'Mesajlar kaydedildi.' : 'Kaydedilemedi.', res.ok ? 'check-circle' : 'alert-circle');
};
const _applyVars = applyWaVariables;
applyWaVariables = (text, c) => Object.entries({ ...myVars, kalan: Math.max(0, (c.price || 0) - (c.paid || 0)) + ' TL', yorum: REVIEW_URL })
    .reduce((t, [k, v]) => t.split(`{${k}}`).join(v), _applyVars(String(text).replaceAll('{kalan} TL', '{kalan}'), { ...c }));

const settings = $id('sec-whatsapp');
const serverCards = [...settings.children].filter(el => el.id !== 'waTemplatesCard');
const tabs = make('div', 'lp-tabs');
settings.prepend(tabs);
settings.append(waBox, msgCard, studioForm);
const TABS = [['💬 WhatsApp', [waBox, msgCard]], ['🏷️ Stüdyo kartı', [studioForm]], ['🖥️ Sunucu & Yedek', serverCards]];
let settingsTab = 0;
function showSettings() {
    TABS.forEach(([, cards], i) => cards.forEach(c => c.style.display = i === settingsTab ? '' : 'none'));
    [...tabs.children].forEach((b, i) => b.className = i === settingsTab ? 'on' : '');
}
TABS.forEach(([name], i) => {
    const b = make('button', '');
    b.type = 'button';
    b.textContent = name;
    b.onclick = () => { settingsTab = i; showSettings(); };
    tabs.appendChild(b);
});
showSettings();
new MutationObserver(() => { if (!settings.classList.contains('hidden') && !Object.keys(drafts).length) loadMessages(); })
    .observe(settings, { attributes: true, attributeFilter: ['class'] });
if (AUTH_TOKEN && AUTH_ROLE === 'admin') loadMessages();
