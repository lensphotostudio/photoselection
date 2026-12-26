const WORKFLOW_STAGES = [
    'Rezervasyon yapıldı',
    'Çekim yapıldı',
    'Fotoğraflar yüklendi',
    'Seçim tamamlandı',
    'Düzenleme yapılıyor',
    'Tasarım onay bekliyor',
    'Tasarım onaylandı',
    'Baskıda',
    'Teslimata hazır',
    'Teslim edildi'
];

function toggleSidebar(open) {
    document.getElementById('adminSidebar').classList.toggle('-translate-x-full', !open);
    document.getElementById('sidebarOverlay').classList.toggle('hidden', !open);
}

function setAdminSection(sec) {
    document.querySelectorAll('.admin-section').forEach(el => el.classList.add('hidden'));
    document.getElementById('sec-' + sec)?.classList.remove('hidden');
    sessionStorage.setItem('lens_sec', sec);
    document.querySelectorAll('.admin-nav-btn').forEach(b => {
        const act = b.getAttribute('data-nav') === sec;
        b.className = act ? 'admin-nav-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition bg-brand-50 text-brand-700' : 'admin-nav-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition text-slate-600 hover:bg-slate-50';
    });
    const titles = {
        dashboard: 'Bugün',
        notifications: 'Akıllı Bildirimler',
        calendar: 'Takvim & Çakışma',
        customers: 'Müşteriler & Galeriler',
        packages: 'Paketler',
        accounting: 'Muhasebe & Gider',
        whatsapp: 'Ayarlar'
    };
    document.getElementById('adminPageTitle').textContent = titles[sec] || 'Yönetim';
    toggleSidebar(false);
    ensureCustomerToolbarExtras();
    renderDashboard();
    renderNotifications();
    renderCalendar();
    renderCustomersTable();
    renderPackages();
    renderAccounting();
    renderWhatsappTemplates();
    if (sec === 'whatsapp') renderWaTemplatesEditor();
    const fInp = document.getElementById('funnelUrlInput');
    if (fInp) fInp.value = FUNNEL_URL;
    lucide.createIcons();
}

function ensureCustomerToolbarExtras() {
    const statusSel = document.getElementById('custStatusFilter');
    if (!statusSel || document.getElementById('custPaymentFilter')) return;
    const parent = statusSel.parentElement;
    const paySel = document.createElement('select');
    paySel.id = 'custPaymentFilter';
    paySel.onchange = renderCustomersTable;
    paySel.className = 'px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 outline-none focus:border-brand-500';
    paySel.innerHTML = `<option value="all">Tüm Ödemeler</option><option value="unpaid">Sadece Kalanı Olanlar</option><option value="paid">Ödendi</option>`;
    parent.appendChild(paySel);

    const csvBtn = document.createElement('button');
    csvBtn.type = 'button';
    csvBtn.onclick = exportAllCustomersCsv;
    csvBtn.className = 'px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0';
    csvBtn.textContent = 'Excel / CSV İndir';
    parent.appendChild(csvBtn);
}

function exportAllCustomersCsv() {
    const headers = ['ID', 'Müşteri Adı', 'Kullanıcı Adı', 'Telefon', 'Tür', 'Tarih', 'Saat', 'Aşama', 'Paket', 'Kota', 'Toplam Ücret', 'Alınan', 'Kalan', 'Kapak Kodu', 'Kanvas Kodu', 'Poster Kodu'];
    const rows = customers.map(c => [
        c.id, c.name, c.username, c.phone, c.type, c.date, c.time, c.status, c.packageName, c.quota,
        c.price, c.paid, Math.max(0, (c.price || 0) - (c.paid || 0)), c.coverCode || '', c.canvasCode || '', c.posterCode || ''
    ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'));
    const csv = '\uFEFF' + headers.join(';') + '\n' + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lens_musteriler_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Tüm müşteri listesi CSV olarak indirildi.', 'check-circle');
}

function saveFunnelUrl() {
    const url = (document.getElementById('funnelUrlInput')?.value || '').trim().replace(/\/+$/, '');
    if (!url) return showToast('Geçerli bir adres girin.', 'alert-circle');
    FUNNEL_URL = url;
    localStorage.setItem('lens_funnel_url', url);
    API_BASE = url;
    loadStateFromBackend();
    checkBackendMaintenance(true);
}

function resetFunnelUrl() {
    localStorage.removeItem('lens_funnel_url');
    FUNNEL_URL = DEFAULT_TUNNEL_URL;
    API_BASE = window.location.hostname.includes('github.io') ? FUNNEL_URL : 'http://127.0.0.1:8000';
    document.getElementById('funnelUrlInput').value = FUNNEL_URL;
    loadStateFromBackend();
    showToast('Varsayılan adrese dönüldü.', 'rotate-ccw');
}

async function triggerDbBackup() {
    const res = await apiFetch('/api/backups/run', { method: 'POST' });
    if (!res.ok) return showToast('Yedekleme başarısız.', 'alert-circle');
    const log = await res.json();
    showToast(`Yedek alındı: ${log.file_path}`, 'check-circle');
}

function getWhatsappLink(phone, text) {
    let p = String(phone || '').replace(/\D/g, '');
    if (p.startsWith('0')) p = '90' + p.slice(1);
    else if (p.length === 10) p = '90' + p;
    return `https://web.whatsapp.com/send?phone=${p}&text=${encodeURIComponent(text || '')}`;
}

function getStatusBadgeClass(status) {
    const map = {
        'Rezervasyon yapıldı': 'bg-slate-100 text-slate-700',
        'Rezervasyon alındı': 'bg-slate-100 text-slate-700',
        'Çekim yapıldı': 'bg-indigo-50 text-indigo-700 border border-indigo-200',
        'Fotoğraflar yüklendi': 'bg-sky-50 text-sky-700 border border-sky-200',
        'Müşteri seçim yapıyor': 'bg-amber-50 text-amber-700 border border-amber-200',
        'Seçim tamamlandı': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        'Düzenleme yapılıyor': 'bg-brand-50 text-brand-700 border border-brand-200',
        'Tasarım onay bekliyor': 'bg-orange-50 text-orange-700 border border-orange-200',
        'Tasarım onaylandı': 'bg-teal-50 text-teal-700 border border-teal-200',
        'Baskıda': 'bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200',
        'Teslimata hazır': 'bg-amber-50 text-amber-700 border border-amber-200',
        'Teslim edildi': 'bg-purple-50 text-purple-700 border border-purple-200'
    };
    return map[status] || 'bg-slate-100 text-slate-600';
}

function renderDashboard() {
    const unread = notifications.filter(n => !n.sent).length;
    document.getElementById('sidebarNotifBadge').textContent = unread;
    document.getElementById('headerNotifBadge').textContent = unread;
    const totalRem = customers.reduce((s, c) => s + Math.max(0, (c.price || 0) - (c.paid || 0)), 0);
    document.getElementById('dashboardKpiGrid').innerHTML = `
        <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm"><div class="text-xs font-semibold text-slate-500">Toplam Organizasyon</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${customers.length}</div></div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm"><div class="text-xs font-semibold text-slate-500">Seçim Bekleyen</div><div class="text-2xl font-extrabold text-amber-600 mt-1">${customers.filter(c => c.status === 'Müşteri seçim yapıyor' || c.status === 'Fotoğraflar yüklendi').length}</div></div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm"><div class="text-xs font-semibold text-slate-500">Düzenlemede</div><div class="text-2xl font-extrabold text-brand-600 mt-1">${customers.filter(c => c.status === 'Düzenleme yapılıyor').length}</div></div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm"><div class="text-xs font-semibold text-slate-500">Bekleyen Bakiye</div><div class="text-2xl font-extrabold text-emerald-600 mt-1">${formatMoney(totalRem)}</div></div>
    `;
    document.getElementById('dashboardNotifSummary').innerHTML = notifications.length ? notifications.slice(0, 4).map(n => `<div class="p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2"><div class="min-w-0"><div class="text-xs font-bold text-slate-800 truncate">${escapeHtml(n.title)}</div><div class="text-[11px] text-slate-500">${escapeHtml(n.customer)}</div></div><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-50 text-brand-700">${escapeHtml(n.level)}</span></div>`).join('') : `<div class="text-xs text-slate-400 py-4 text-center">Henüz bildirim yok.</div>`;
    document.getElementById('dashboardUpcomingEvents').innerHTML = customers.length ? customers.slice(0, 6).map(c => `<div onclick="openCustomerDetail(${c.id})" class="p-3 rounded-xl border border-slate-100 hover:bg-brand-50/40 cursor-pointer flex items-center justify-between gap-2"><div><div class="text-xs font-bold text-slate-900">${escapeHtml(c.name)}</div>${activityLine(c)}<div class="text-[11px] text-slate-500">${escapeHtml(c.date)} • ${escapeHtml(c.time)} • ${escapeHtml(c.venue || 'Mekân belirtilmedi')}</div></div><span class="text-[10px] font-bold px-2 py-1 rounded-lg ${getStatusBadgeClass(c.status)}">${escapeHtml(c.status)}</span></div>`).join('') : `<div class="text-xs text-slate-400 py-4 text-center">Henüz kayıtlı organizasyon yok.</div>`;
}

function setNotifFilter(f) { notifFilter = f; renderNotifications(); }
function renderNotifications() {
    const list = notifFilter === 'all' ? notifications : notifications.filter(n => n.level === notifFilter);
    document.getElementById('notificationsList').innerHTML = list.length ? list.map(n => `
        <div class="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
                <div class="text-sm font-bold text-slate-900">${escapeHtml(n.title)}</div>
                <div class="text-xs text-slate-500">${escapeHtml(n.customer)} — ${escapeHtml(n.desc)}</div>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
                <button type="button" onclick="respondNotification(${n.id}, true)" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Evet (Onayla)</button>
                <button type="button" onclick="respondNotification(${n.id}, false)" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">${n.action === 'unlock_selection' ? 'Reddet' : 'Hayır (2 Gün Sonra)'}</button>
                ${n.sent ? '<span class="text-xs font-bold text-emerald-600">Gönderildi</span>' : `<button type="button" onclick="sendNotifWhatsapp(${n.id})" class="px-3 py-1.5 rounded-xl bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 text-xs font-bold">WA Aç</button>`}
            </div>
        </div>
    `).join('') : `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">Bildirim bulunamadı.</div>`;
}

async function respondNotification(notifId, approved) {
    const res = await apiFetch(`/api/notifications/${notifId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved, snooze_days: 2 })
    });
    if (!res.ok) return showToast('İşlem yapılamadı.', 'alert-circle');
    await loadStateFromBackend();
    renderNotifications();
    renderCustomersTable();
    showToast(approved ? 'Onaylandı ve aşama güncellendi.' : '2 gün sonra tekrar hatırlatılacak.', 'check-circle');
}

async function sendNotifWhatsapp(id) {
    const res = await apiFetch(`/api/notifications/${id}/approve-whatsapp`, { method: 'POST' });
    if (!res.ok) return showToast('Onay başarısız.', 'alert-circle');
    const d = await res.json();
    if (d.whatsapp_web_url) sendWa(d.whatsapp_web_url);
    await loadStateFromBackend();
    renderDashboard();
    renderNotifications();
}

function setCalView(v) {
    calView = v;
    document.getElementById('calBtnMonth').className = v === 'month' ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-600 text-white' : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600';
    document.getElementById('calBtnWeek').className = v === 'week' ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-600 text-white' : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600';
    renderCalendar();
}
function renderCalendar() {
    const days = calView === 'month' ? Array.from({ length: 31 }, (_, i) => i + 1) : [21, 22, 23, 24, 25, 26, 27];
    document.getElementById('calendarContainer').innerHTML = `<div class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">${days.map(d => {
        const ds = `2026-12-${String(d).padStart(2, '0')}`;
        const evs = customers.filter(c => c.date === ds);
        const conflict = evs.length > 1;
        return `<div class="min-h-[96px] p-2.5 rounded-xl border ${conflict ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-slate-50/40'}"><div class="flex items-center justify-between mb-1"><span class="text-xs font-bold text-slate-500">${d} Ara</span>${conflict ? '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white">Çakışma</span>' : ''}</div>${evs.map(ev => `<button onclick="openCustomerDetail(${ev.id})" class="w-full text-left px-2 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-bold truncate mb-1">${escapeHtml(ev.name)}</button>`).join('')}</div>`;
    }).join('')}</div>`;
}

function renderCustomersTable() {
    const q = (document.getElementById('custTableSearch')?.value || '').trim().toLowerCase();
    const st = document.getElementById('custStatusFilter')?.value || 'Tümü';
    const pf = document.getElementById('custPaymentFilter')?.value || 'all';
    const list = customers.filter(c => {
        const rem = Math.max(0, (c.price || 0) - (c.paid || 0));
        const matchQ = !q || c.name.toLowerCase().includes(q) || c.username.toLowerCase().includes(q) || (c.phone || '').includes(q);
        const matchS = st === 'Tümü' || c.status === st;
        const matchP = pf === 'all' || (pf === 'unpaid' && rem > 0) || (pf === 'paid' && rem === 0);
        return matchQ && matchS && matchP;
    });
    document.getElementById('customersTableBody').innerHTML = list.length ? list.map(c => {
        const rem = Math.max(0, (c.price || 0) - (c.paid || 0));
        return `<tr class="hover:bg-slate-50/80">
            <td class="py-3 px-4"><div class="font-bold text-slate-900">${escapeHtml(c.name)}</div>${activityLine(c)}<div class="text-[11px] text-slate-500 font-mono">${escapeHtml(c.type)} • ${escapeHtml(c.username)} • ${escapeHtml(c.phone)}</div></td>
            <td class="py-3 px-4"><span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${c.loggedIn ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${c.loggedIn ? 'Giriş Yapıldı' : 'Bekliyor'}</span></td>
            <td class="py-3 px-4"><span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${getStatusBadgeClass(c.status)}">${escapeHtml(c.status)}</span>${lateBadge(c)}</td>
            <td class="py-3 px-4 text-xs">${escapeHtml(c.packageName)}<div class="text-[10px] text-slate-400">Kota: ${c.quota}</div></td>
            <td class="py-3 px-4 text-xs"><div class="font-bold text-slate-900">${formatMoney(c.price)}</div><div class="text-[10px] font-semibold ${rem > 0 ? 'text-amber-600' : 'text-emerald-600'}">${rem > 0 ? 'Kalan: ' + formatMoney(rem) : 'Ödendi'}</div></td>
            <td class="py-3 px-4 text-right whitespace-nowrap">
                ${c.phone ? `<button type="button" onclick="openWaConfirmModal(${c.id}, 'gallery_ready')" class="inline-flex items-center px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold mr-1">WA</button>` : ''}
                <button onclick="openCustomerDetail(${c.id})" class="px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold">Detay</button>
            </td>
        </tr>`;
    }).join('') : `<tr><td colspan="6" class="py-8 text-center text-xs text-slate-400">Kayıtlı müşteri bulunamadı.</td></tr>`;
}

function openCustomerDetail(id) {
    const c = customers.find(x => x.id === id);
    if (!c) return;
    const rem = Math.max(0, (c.price || 0) - (c.paid || 0));
    document.getElementById('cdName').textContent = c.name;
    document.getElementById('cdTypeBadge').textContent = c.type;
    document.getElementById('cdLoginBadge').textContent = c.loggedIn ? 'Giriş Yapıldı' : 'Henüz Girmedi';
    document.getElementById('cdLoginBadge').className = `text-[11px] font-bold px-2.5 py-0.5 rounded-full ${c.loggedIn ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`;
    document.getElementById('cdSubMeta').textContent = `${c.username} • ${c.phone || 'Telefon yok'} • ${c.date} ${c.time}`;

    const designCount = (c.designPages || []).length;
    const clipCount = (c.clipsList || []).length;
    const notes = Array.isArray(c.notes) ? c.notes : [];
    const selectedCodes = Array.isArray(c.selected) ? c.selected : [];
    const noteCodes = notes.map(n => n.code).filter(Boolean);
    const noteOrQuery = noteCodes.join(' OR ');
    const allSearchCodes = Array.from(new Set([...selectedCodes, ...noteCodes, c.coverCode, c.canvasCode, c.posterCode].filter(Boolean)));
    const allOrQuery = allSearchCodes.join(' OR ');
    const doneMap = getNoteDoneMap(c.id);
    const isTimerExpired = Boolean(c.lockTimerEnd && Date.now() >= Number(c.lockTimerEnd));
    const isEffectivelyLocked = Boolean(c.locked || !c.selectionEnabled || c.status === 'Seçim tamamlandı' || c.lockTimerEnd);
    const summaryText = buildOrderSummaryText(c);

    const notesListHtml = notes.length
        ? notes.map((n, idx) => {
            const code = String(n.code || '').trim();
            const noteKey = `${code}::${idx}`;
            const isDone = Boolean(doneMap[noteKey]);
            return `
            <div class="p-2.5 rounded-xl bg-white border border-amber-200/80 flex items-center justify-between gap-2 text-xs">
                <label class="flex items-start sm:items-center gap-2 min-w-0 cursor-pointer select-none">
                    <input type="checkbox" ${isDone ? 'checked' : ''} onchange="toggleCustomerNoteDone(${c.id}, '${escapeHtml(noteKey)}', this.checked)" class="mt-0.5 sm:mt-0 rounded border-amber-400 text-amber-600 focus:ring-amber-500 shrink-0">
                    <span class="min-w-0 ${isDone ? 'line-through text-slate-400' : ''}">
                        <span class="font-mono font-bold text-amber-900 mr-2">${escapeHtml(code)}</span>
                        <span class="text-slate-700">${escapeHtml(n.text || '')}</span>
                    </span>
                </label>
            </div>`;
        }).join('')
        : `<div class="text-xs text-slate-400 py-2">Müşteri henüz fotoğraf notu bırakmamış.</div>`;

    document.getElementById('customerDetailBody').innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <div class="text-xs font-bold text-slate-900">Aşama &amp; Erişim Kontrolü</div>
                    ${isEffectivelyLocked ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">Kilitlendi</span>' : ''}
                </div>
                <select id="cdStatusSelect" class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">
                    ${WORKFLOW_STAGES.map(s => `<option value="${s}" ${c.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
                <div class="space-y-2 pt-1 text-xs">
                    <label class="flex gap-2 p-2.5 rounded-xl bg-white border border-slate-200"><input id="cdOpenCheck" type="checkbox" ${isEffectivelyLocked ? '' : 'checked'}><span><b>Müşteri seçim yapabilsin</b><br>${isTimerExpired || c.status === 'Seçim tamamlandı' || c.lockTimerEnd ? 'Seçim tamamlanmış. İşaretlersen süresiz olarak tekrar açılır.' : 'İşareti kaldırırsan seçim kilitlenir.'}</span></label>
                    <label class="flex gap-2 p-2.5 rounded-xl bg-white border border-slate-200"><input id="cdDownloadCheck" type="checkbox" ${c.downloadEnabled ? 'checked' : ''}><span><b>Müşteri fotoğraf indirebilsin</b></span></label>
                    <p class="text-slate-500">Kanvas seçimi, pakette Kanvas işaretliyse kendiliğinden açılır.</p>
                    <p>Mevcut PIN: <b class="font-mono">${escapeHtml(c.pin || 'kayıtlı değil, yeni PIN yazın')}</b></p>
                </div>
                <div class="flex gap-2 pt-1">
                    <input id="cdNewPinInput" type="text" placeholder="Yeni PIN (en az 6 hane)" class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono">
                    <button type="button" onclick="saveCustomerDetailChanges(${c.id})" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold">Kaydet</button>
                </div>
            </div>

            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div class="text-xs font-bold text-slate-900">Ödeme / Bakiye &amp; Kota Düzenleme</div>
                <div class="grid grid-cols-3 gap-2 text-center">
                    <div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500">Toplam</div><div class="text-xs font-extrabold text-slate-900">${formatMoney(c.price)}</div></div>
                    <div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500">Alınan</div><div class="text-xs font-extrabold text-emerald-600">${formatMoney(c.paid)}</div></div>
                    <div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500">Kalan</div><div class="text-xs font-extrabold text-amber-600">${formatMoney(rem)}</div></div>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    <div>
                        <label class="block text-[10px] font-bold text-slate-500 mb-1">Kota</label>
                        <input id="cdQuotaInput" type="number" value="${c.quota || 0}" class="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold">
                    </div>
                    <div>
                        <label class="block text-[10px] font-bold text-slate-500 mb-1">Toplam (₺)</label>
                        <input id="cdPriceInput" type="number" value="${c.price || 0}" class="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold">
                    </div>
                    <div>
                        <label class="block text-[10px] font-bold text-slate-500 mb-1">Ödenen (₺)</label>
                        <input id="cdPaidInput" type="number" value="${c.paid || 0}" class="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold">
                    </div>
                    <div class="flex items-end">
                        <button type="button" onclick="saveCustomerQuotaAndPrice(${c.id})" class="w-full py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold">Güncelle</button>
                    </div>
                </div>
                <div class="flex gap-2 pt-1">
                    <input id="cdAddPaymentInput" type="number" min="0" placeholder="Hızlı ödeme ekle (₺)" class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs">
                    <button type="button" onclick="addQuickPayment(${c.id}, ${Number(c.paid || 0)})" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Ödeme Ekle</button>
                </div>
            </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
            <div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs">
                <span class="text-indigo-600 font-bold">Seçilen Albüm Kapağı:</span>
                <span class="font-mono font-bold text-indigo-900 ml-1">${escapeHtml(c.coverCode || 'Henüz seçilmedi')}</span>
            </div>
            <div class="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs">
                <span class="text-emerald-600 font-bold">Seçilen Kanvas Tablo:</span>
                <span class="font-mono font-bold text-emerald-900 ml-1">${escapeHtml(c.canvasCode || 'Henüz seçilmedi')}</span>
            </div>
            ${c.poster !== 'Yok' || c.posterCode ? `<div class="p-3 rounded-xl bg-orange-50/60 border border-orange-200 text-xs">
                <span class="text-orange-600 font-bold">Seçilen Poster:</span>
                <span class="font-mono font-bold text-orange-900 ml-1">${escapeHtml(c.posterCode || 'Henüz seçilmedi')}</span>
            </div>` : ''}
        </div>

        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div class="text-xs font-bold text-slate-900">4 TB HDD Klasör Yolu Bağla (Ham / Düzenlenen)</div>
            <div class="flex flex-col sm:flex-row gap-2">
                <input id="hddFolderPathInput" type="text" value="${escapeHtml(c.hddPath || '')}" placeholder="H:\\ALBÜMLER\\2026\\01 AHMET AYSE" class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono">
                <button type="button" onclick="saveCustomerHddPath(${c.id}, 'raw')" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shrink-0">Ham Klasör Tara</button>
                <button type="button" onclick="saveCustomerHddPath(${c.id}, 'edited')" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold shrink-0">Düzenlenen Tara</button>
            </div>
            <div class="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200/70">
                <input id="cdHeroPhotoInput" type="text" value="${escapeHtml(c.heroPhoto || '')}" placeholder="Karşılama Ana Fotoğraf Dosya Adı (örn: LEF00012.JPG)" class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono">
                <button type="button" onclick="saveCustomerHeroPhoto(${c.id})" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0">Ana Fotoğraf Yap</button>
                <button type="button" onclick="copyCustomerInviteLink('${escapeHtml(c.username)}')" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0">Linki Kopyala</button>
            </div>
        </div>

        <div class="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-200/80 space-y-3">
            <div class="flex items-center justify-between">
                <div class="text-xs font-bold text-indigo-900">Albüm Tasarım Sayfaları (Müşteri Önizlemesi)</div>
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${c.designApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-white text-indigo-700 border border-indigo-200'}">
                    ${designCount} sayfa • ${c.designApproved ? 'Onaylandı' : 'Onay Bekliyor'}
                </span>
            </div>
            <div class="flex flex-col sm:flex-row gap-2">
                <input id="designFolderPathInput" type="text" value="${escapeHtml(c.designFolderPath || '')}" placeholder="H:\\ALBÜMLER\\2026\\01 AHMET AYSE\\TASARIM" class="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono">
                <button type="button" onclick="scanCustomerDesignPages(${c.id})" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0">Tasarım Klasörü Tara</button>
            </div>
        </div>

        <div class="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/80 space-y-3">
            <div class="flex items-center justify-between">
                <div class="text-xs font-bold text-sky-950">Klipler &amp; Video Teslimatı (MP4 / MOV / WEBM)</div>
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white text-sky-800 border border-sky-200">
                    ${clipCount} klip
                </span>
            </div>
            <div class="flex flex-col sm:flex-row gap-2">
                <input id="clipsFolderPathInput" type="text" value="${escapeHtml(c.clipsFolderPath || '')}" placeholder="H:\\ALBÜMLER\\2026\\01 AHMET AYSE\\KLIPLER" class="flex-1 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-mono">
                <button type="button" onclick="scanCustomerClips(${c.id})" class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0">Klip Klasörü Tara</button>
            </div>
        </div>

        <div class="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-bold text-amber-950">Müşteri Notları &amp; İşaretlenen Fotoğraflar (${notes.length})</div>
                <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" onclick="copyOrQuery(${c.id}, 'all')" class="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-900 text-[10px] font-bold">Tüm Seçilenler (OR)</button>
                    <button type="button" onclick="copyOrQuery(${c.id}, 'notes')" class="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-[10px] font-bold">Sadece Notlu Olanlar (OR)</button>
                    <button type="button" onclick="downloadOrderSummaryTxt(${c.id})" class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold">Siparis_Ozet.txt İndir</button>
                </div>
            </div>
            <div class="space-y-2 max-h-48 overflow-y-auto">${notesListHtml}</div>
            ${allOrQuery ? `<div class="text-[10px] font-mono text-amber-900/80 bg-white/80 border border-amber-200/70 rounded-xl px-3 py-2 break-all">Arama Kodu (OR): ${escapeHtml(allOrQuery)}</div>` : ''}
            ${noteOrQuery ? `<div class="text-[10px] font-mono text-amber-950 bg-amber-100/70 border border-amber-200 rounded-xl px-3 py-1.5 break-all">Notlu OR: ${escapeHtml(noteOrQuery)}</div>` : ''}
            <div class="pt-1 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-amber-900">Siparis_Ozet.txt Önizleme</span>
                    <button type="button" onclick="copyOrderSummaryTxt(${c.id})" class="px-2.5 py-1 rounded-lg bg-amber-900 hover:bg-amber-800 text-white text-[10px] font-bold">Özeti Kopyala</button>
                </div>
                <pre id="cdOrderSummaryPre" class="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono leading-relaxed overflow-x-auto max-h-52 whitespace-pre-wrap">${escapeHtml(summaryText)}</pre>
            </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
            ${c.phone ? `<button type="button" onclick="openWaConfirmModal(${c.id}, 'gallery_ready')" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">WhatsApp Gönder</button>` : ''}
            <button type="button" onclick="exportSelectionFile(${c.id}, 'txt')" class="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold">Seçilenleri TXT İndir</button>
            <button type="button" onclick="exportSelectionFile(${c.id}, 'csv')" class="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold">Seçilenleri CSV İndir</button>
            <button type="button" onclick="deleteCustomer(${c.id})" class="ml-auto px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold">Müşteriyi Sil</button>
        </div>
    `;
    document.getElementById('customerDetailModal').classList.remove('hidden');
    lucide.createIcons();
}

function buildCustomerInviteLink(username) {
    const base = window.location.href.split('?')[0].split('#')[0];
    return `${base}?u=${encodeURIComponent(username || '')}`;
}

function copyCustomerInviteLink(username) {
    copyText(buildCustomerInviteLink(username), 'Müşteri davet linki kopyalandı.');
}

async function saveCustomerHeroPhoto(customerId) {
    const hero_photo = (document.getElementById('cdHeroPhotoInput')?.value || '').trim();
    const res = await apiFetch(`/api/customers/${customerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hero_photo })
    });
    if (!res.ok) return showToast('Ana fotoğraf kaydedilemedi.', 'alert-circle');
    await loadStateFromBackend();
    openCustomerDetail(customerId);
    showToast('Karşılama ana fotoğrafı güncellendi.', 'check-circle');
}

async function saveCustomerQuotaAndPrice(customerId) {
    const quota = Number(document.getElementById('cdQuotaInput')?.value || 0);
    const price = Number(document.getElementById('cdPriceInput')?.value || 0);
    const paid = Number(document.getElementById('cdPaidInput')?.value || 0);
    const res = await apiFetch(`/api/customers/${customerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quota, price, paid })
    });
    if (!res.ok) return showToast('Kaydedilemedi.', 'alert-circle');
    await loadStateFromBackend();
    openCustomerDetail(customerId);
    renderCustomersTable();
    renderAccounting();
    renderDashboard();
    showToast('Kota ve ücret bilgileri güncellendi.', 'check-circle');
}

function getNoteDoneStorageKey(customerId) {
    return `lens_note_done_${customerId}`;
}

function getNoteDoneMap(customerId) {
    try {
        return JSON.parse(localStorage.getItem(getNoteDoneStorageKey(customerId)) || '{}');
    } catch (_) {
        return {};
    }
}

function toggleCustomerNoteDone(customerId, noteKey, checked) {
    const map = getNoteDoneMap(customerId);
    map[noteKey] = Boolean(checked);
    localStorage.setItem(getNoteDoneStorageKey(customerId), JSON.stringify(map));
    openCustomerDetail(customerId);
}

function copyOrQuery(customerId, mode) {
    const c = customers.find(x => x.id === customerId);
    if (!c) return;
    const notes = Array.isArray(c.notes) ? c.notes : [];
    const noteCodes = notes.map(n => String(n.code || '').trim()).filter(Boolean);
    const selectedCodes = Array.isArray(c.selected) ? c.selected.filter(Boolean) : [];
    const codes = mode === 'notes'
        ? Array.from(new Set(noteCodes))
        : Array.from(new Set([...selectedCodes, ...noteCodes, c.coverCode, c.canvasCode, c.posterCode].filter(Boolean)));
    if (!codes.length) {
        return showToast(mode === 'notes' ? 'Notlu fotoğraf kodu bulunamadı.' : 'Kopyalanacak fotoğraf kodu yok.', 'alert-circle');
    }
    copyText(codes.join(' OR '), mode === 'notes' ? 'Notlu fotoğraflar (OR) kopyalandı' : 'Tüm seçilenler (OR) kopyalandı');
}

function buildOrderSummaryText(c) {
    const notes = Array.isArray(c.notes) ? c.notes : [];
    const selectedCodes = Array.isArray(c.selected) ? c.selected.filter(Boolean) : [];
    const noteCodes = notes.map(n => String(n.code || '').trim()).filter(Boolean);
    const allCodes = Array.from(new Set([...selectedCodes, ...noteCodes, c.coverCode, c.canvasCode, c.posterCode].filter(Boolean)));
    const doneMap = getNoteDoneMap(c.id);

    const lines = [
        `MÜŞTERİ: ${c.name} (${c.type})`,
        `PAKET / KOTA: ${c.packageName} • Seçilen: ${selectedCodes.length} / ${c.quota}`,
        '',
        '=== 1. ARAMA KODU (Windows / Lightroom / ACDSee için kopyala) ===',
        allCodes.length ? allCodes.join(' OR ') : 'Kod bulunamadı',
        '',
        '=== 2. KAPAK & KANVAS SEÇİMİ ===',
        `Albüm Kapağı: ${c.coverCode || 'Seçilmedi'}`,
        `Kanvas Tablo: ${c.canvasCode || 'Seçilmedi'}`,
        ...(c.poster !== 'Yok' ? [`Poster: ${c.posterCode || 'Seçilmedi'}`] : []),
        '',
        '=== 3. FOTOĞRAF BAZLI NOTLAR (Sadece not yazılanlar) ===',
        ...(notes.length
            ? notes.map((n, idx) => {
                const code = String(n.code || '').trim();
                const checked = doneMap[`${code}::${idx}`] ? 'x' : ' ';
                return `[${checked}] [${code}] -> ${n.text || ''}`;
            })
            : ['Not bırakılmamış.'])
    ];

    return lines.join('\n');
}

function copyOrderSummaryTxt(customerId) {
    const c = customers.find(x => x.id === customerId);
    if (!c) return;
    copyText(buildOrderSummaryText(c), 'Sipariş özeti kopyalandı');
}

function downloadOrderSummaryTxt(customerId) {
    const c = customers.find(x => x.id === customerId);
    if (!c) return;
    const summaryText = buildOrderSummaryText(c);

    const safeName = String(c.name || 'Musteri')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'Musteri';

    const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}_Siparis_Ozet.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`${safeName}_Siparis_Ozet.txt indirildi.`, 'check-circle');
}

function closeCustomerDetail() { document.getElementById('customerDetailModal').classList.add('hidden'); }

async function setCustomerCoverOrCanvas(customerId, code, kind) {
    const clean = String(code || '').trim();
    if (!clean) return showToast('Geçerli bir fotoğraf kodu yok.', 'alert-circle');
    const payload = kind === 'cover' ? { cover_code: clean } : { canvas_code: clean };
    const res = await apiFetch(`/api/customers/${customerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    if (!res.ok) return showToast('Kapak/Kanvas güncellenemedi.', 'alert-circle');
    await loadStateFromBackend();
    renderCustomersTable();
    openCustomerDetail(customerId);
    showToast(`${clean} ${kind === 'cover' ? 'albüm kapağı' : 'kanvas tablo'} olarak işaretlendi.`, 'check-circle');
}

async function applyManualCodesToCoverCanvas(customerId) {
    const raw = (document.getElementById('cdManualCodesInput')?.value || '').trim();
    const codes = raw.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
    if (!codes.length) return showToast('En az bir fotoğraf kodu girin.', 'alert-circle');
    const payload = { cover_code: codes[0] };
    if (codes[1]) payload.canvas_code = codes[1];
    const res = await apiFetch(`/api/customers/${customerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    if (!res.ok) return showToast('Kodlar kaydedilemedi.', 'alert-circle');
    await loadStateFromBackend();
    renderCustomersTable();
    openCustomerDetail(customerId);
    showToast('Kapak / Kanvas kodları güncellendi.', 'check-circle');
}

async function saveCustomerDetailChanges(customerId) {
    const payload = { download_enabled: document.getElementById('cdDownloadCheck').checked };
    const stage = document.getElementById('cdStatusSelect');
    if (!stage.selectedOptions[0].defaultSelected) payload.status = stage.value;
    const open = document.getElementById('cdOpenCheck');
    if (open.checked !== open.defaultChecked) payload.selection_open = open.checked;
    for (const [key, id] of [['quota', 'cdQuotaInput'], ['price', 'cdPriceInput'], ['paid', 'cdPaidInput']]) {
        const el = document.getElementById(id);
        if (el && el.value !== '') payload[key] = Number(el.value);
    }
    const newPin = (document.getElementById('cdNewPinInput')?.value || '').trim();
    if (newPin) payload.pin = newPin;
    const res = await apiFetch(`/api/customers/${customerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    if (!res.ok) return showToast('Değişiklikler kaydedilemedi.', 'alert-circle');
    await loadStateFromBackend();
    renderCustomersTable();
    renderDashboard();
    openCustomerDetail(customerId);
    showToast('Müşteri bilgileri güncellendi.', 'check-circle');
}

async function addQuickPayment(customerId, currentPaid) {
    const add = Number(document.getElementById('cdAddPaymentInput')?.value || 0);
    if (add <= 0) return showToast('Geçerli bir tutar girin.', 'alert-circle');
    const res = await apiFetch(`/api/customers/${customerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paid: currentPaid + add })
    });
    if (!res.ok) return showToast('Ödeme eklenemedi.', 'alert-circle');
    await loadStateFromBackend();
    renderCustomersTable();
    renderAccounting();
    renderDashboard();
    openCustomerDetail(customerId);
    showToast(`${formatMoney(add)} ödeme eklendi.`, 'check-circle');
}

async function saveCustomerHddPath(customerId, stage = 'raw') {
    const path = (document.getElementById('hddFolderPathInput')?.value || '').trim();
    const res = await apiFetch('/api/photos/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id: customerId, path, stage })
    });
    if (!res.ok) return showToast('HDD klasörü taranamadı.', 'alert-circle');
    const d = await res.json();
    await loadStateFromBackend();
    renderCustomersTable();
    openCustomerDetail(customerId);
    showToast(`${d.count} fotoğraf bulundu, hazırlanıyor. Bitince müşteriye açılır.`, 'check-circle');
    watchPreparing(customerId);
}

async function scanCustomerDesignPages(customerId) {
    const path = (document.getElementById('designFolderPathInput')?.value || '').trim();
    if (!path) return showToast('Tasarım klasör yolunu girin.', 'alert-circle');
    const res = await apiFetch(`/api/customers/${customerId}/design-pages/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path })
    });
    if (!res.ok) return showToast('Tasarım klasörü taranamadı.', 'alert-circle');
    const d = await res.json();
    await loadStateFromBackend();
    openCustomerDetail(customerId);
    showToast(`${d.count} albüm tasarım sayfası yüklendi.`, 'check-circle');
}

async function scanCustomerClips(customerId) {
    const path = (document.getElementById('clipsFolderPathInput')?.value || '').trim();
    if (!path) return showToast('Klip klasör yolunu girin.', 'alert-circle');
    const res = await apiFetch(`/api/customers/${customerId}/clips/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path })
    });
    if (!res.ok) return showToast('Klip klasörü taranamadı.', 'alert-circle');
    const d = await res.json();
    await loadStateFromBackend();
    openCustomerDetail(customerId);
    showToast(`${d.count} klip yüklendi.`, 'check-circle');
}

async function exportSelectionFile(customerId, fmt) {
    const res = await apiFetch(`/api/customers/${customerId}/selection/export?fmt=${fmt}`);
    if (!res.ok) return showToast('Dışa aktarma başarısız.', 'alert-circle');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fmt === 'csv' ? 'secilenler.csv' : 'secilenler.txt';
    a.click();
    URL.revokeObjectURL(url);
}

async function deleteCustomer(customerId) {
    if (!confirm('Bu müşteri silinsin mi? Geri alınamaz.')) return;
    const res = await apiFetch(`/api/customers/${customerId}`, { method: 'DELETE' });
    if (!res.ok) return showToast('Silme başarısız.', 'alert-circle');
    closeCustomerDetail();
    await loadStateFromBackend();
    renderCustomersTable();
    renderDashboard();
    renderAccounting();
    showToast('Müşteri silindi.', 'trash-2');
}

function openNewEventModal() {
    const sel = document.getElementById('evPackage');
    sel.innerHTML = `<option value="Özel Paket">Özel Paket</option>` + packages.map(p => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`).join('');
    document.getElementById('newEventModal').classList.remove('hidden');
}

async function saveNewEvent(e) {
    e.preventDefault();
    const pkgName = document.getElementById('evPackage').value;
    const pkg = packages.find(p => p.name === pkgName);
    const payload = {
        name: document.getElementById('evName').value.trim(),
        username: document.getElementById('evUsername').value.trim().toLowerCase(),
        pin: document.getElementById('evPin').value.trim(),
        phone: document.getElementById('evPhone').value.trim(),
        event_type: document.getElementById('evType').value,
        event_date: document.getElementById('evDate').value,
        event_time: document.getElementById('evTime').value.trim(),
        venue: document.getElementById('evVenue').value.trim(),
        features: readFeatureBox(document.getElementById('evFeatures')),
        has_drone: readFeatureBox(document.getElementById('evFeatures')).items.includes('Drone'),
        has_jib: readFeatureBox(document.getElementById('evFeatures')).items.includes('Jimmy Jib'),
        package_name: pkgName,
        quota: pkg ? pkg.quota : 30,
        selection_enabled: pkg ? pkg.selectionEnabled : true,
        price: Number(document.getElementById('evPrice').value || 0),
        paid: Number(document.getElementById('evPaid').value || 0)
    };
    const res = await apiFetch('/api/customers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!res.ok) return showToast('Müşteri kaydedilemedi.', 'alert-circle');
    closeModal('newEventModal');
    await loadStateFromBackend();
    renderCustomersTable();
    renderCalendar();
    renderDashboard();
    renderAccounting();
    showToast('Müşteri kaydedildi.', 'check-circle');
}

function renderPackages() {
    document.getElementById('packagesGrid').innerHTML = packages.map(p => `
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
                <h3 class="text-sm font-bold text-slate-900">${escapeHtml(p.name)}</h3>
                <p class="text-xs text-slate-500 mt-1.5 leading-relaxed">${escapeHtml(p.desc)}</p>
                <p class="text-xs font-semibold text-slate-700 mt-2">${escapeHtml(parseFeatures(p.features).items.join(' • '))}</p>
                <button type="button" onclick="openEditPackage(${p.id})" class="mt-3 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700">Düzenle</button>
            </div>
            <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span class="text-xs font-bold text-brand-600">Kota: ${p.quota}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${p.selectionEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${p.selectionEnabled ? 'Seçim Açık' : 'Seçimsiz'}</span>
            </div>
        </div>
    `).join('');
}

let editingPackageId = null;
function openNewPackageModal() {
    editingPackageId = null;
    document.querySelector('#newPackageModal form').reset();
    renderFeatureBox(featureBoxIn(document.querySelector('#newPackageModal form'), 'pkFeatures'), {});
    document.getElementById('newPackageModal').classList.remove('hidden');
}
function openEditPackage(id) {
    const p = packages.find(x => x.id === id);
    if (!p) return;
    openNewPackageModal();
    editingPackageId = id;
    document.getElementById('pkName').value = p.name;
    document.getElementById('pkDesc').value = p.desc;
    document.getElementById('pkQuota').value = p.quota;
    document.getElementById('pkSelection').checked = p.selectionEnabled;
    renderFeatureBox(document.getElementById('pkFeatures'), p.features);
}
async function saveNewPackage(e) {
    e.preventDefault();
    const res = await apiFetch(editingPackageId ? `/api/packages/${editingPackageId}` : '/api/packages', {
        method: editingPackageId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: document.getElementById('pkName').value.trim(),
            description: document.getElementById('pkDesc').value.trim(),
            quota: Number(document.getElementById('pkQuota').value || 0),
            selection_enabled: document.getElementById('pkSelection').checked,
            features: readFeatureBox(document.getElementById('pkFeatures'))
        })
    });
    if (!res.ok) return showToast('Paket eklenemedi.', 'alert-circle');
    closeModal('newPackageModal');
    await loadStateFromBackend();
    renderPackages();
    showToast('Paket kaydedildi.', 'check-circle');
}

function renderAccounting() {
    const totalIncome = customers.reduce((s, c) => s + (c.paid || 0), 0);
    const totalRem = customers.reduce((s, c) => s + Math.max(0, (c.price || 0) - (c.paid || 0)), 0);
    const totalExp = expenses.reduce((s, x) => s + (x.amount || 0), 0);
    document.getElementById('accountingKpis').innerHTML = `
        <div class="bg-white p-4 rounded-2xl border border-slate-200"><div class="text-xs text-slate-500">Alınan</div><div class="text-xl font-extrabold text-emerald-600 mt-1">${formatMoney(totalIncome)}</div></div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200"><div class="text-xs text-slate-500">Kalan</div><div class="text-xl font-extrabold text-amber-600 mt-1">${formatMoney(totalRem)}</div></div>
        <div class="bg-white p-4 rounded-2xl border border-slate-200"><div class="text-xs text-slate-500">Gider</div><div class="text-xl font-extrabold text-rose-600 mt-1">${formatMoney(totalExp)}</div></div>
        <div class="bg-white p-4 rounded-2xl border border-brand-200 bg-brand-50/40"><div class="text-xs text-brand-700">Net Kâr</div><div class="text-xl font-extrabold text-brand-700 mt-1">${formatMoney(totalIncome - totalExp)}</div></div>
    `;
    document.getElementById('incomeTableBody').innerHTML = customers.length ? customers.map(c => `<tr><td class="py-2.5 px-4 font-semibold">${escapeHtml(c.name)}</td><td class="py-2.5 px-4">${formatMoney(c.price)}</td><td class="py-2.5 px-4 text-emerald-600 font-bold">${formatMoney(c.paid)}</td><td class="py-2.5 px-4 text-rose-600 font-bold">${formatMoney(Math.max(0, c.price - c.paid))}</td></tr>`).join('') : `<tr><td colspan="4" class="py-6 text-center text-xs text-slate-400">Gelir kaydı yok.</td></tr>`;
    document.getElementById('expenseTableBody').innerHTML = expenses.length ? expenses.map(ex => `<tr><td class="py-2.5 px-4 text-slate-500">${escapeHtml(ex.date)}</td><td class="py-2.5 px-4 font-semibold">${escapeHtml(ex.title)}</td><td class="py-2.5 px-4">${escapeHtml(ex.cat)}</td><td class="py-2.5 px-4 text-right font-bold text-rose-600">${formatMoney(ex.amount)}</td></tr>`).join('') : `<tr><td colspan="4" class="py-6 text-center text-xs text-slate-400">Gider kaydı yok.</td></tr>`;
}

function openNewExpenseModal() { document.getElementById('newExpenseModal').classList.remove('hidden'); }
async function saveNewExpense(e) {
    e.preventDefault();
    const res = await apiFetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            expense_date: new Date().toISOString().slice(0, 10),
            title: document.getElementById('exTitle').value.trim(),
            category: document.getElementById('exCat').value,
            amount: Number(document.getElementById('exAmount').value || 0)
        })
    });
    if (!res.ok) return showToast('Gider eklenemedi.', 'alert-circle');
    closeModal('newExpenseModal');
    await loadStateFromBackend();
    renderAccounting();
    showToast('Gider kaydedildi.', 'check-circle');
}

const WA_TEMPLATES_STORAGE_KEY = 'lens_wa_templates_v1';
const DEFAULT_WA_TEMPLATES = {
    gallery_ready: {
        label: 'Fotoğraflar Yüklendi (Galeri Linki)',
        text: 'Merhaba {musteri}, fotoğraflarınız yüklendi! Galerinizden seçim yapabilirsiniz.\nLink: {link}\nPIN: {pin}'
    },
    reminder_selection: {
        label: 'Seçim Hatırlatma',
        text: 'Merhaba {musteri}, {tarih} tarihli çekiminizin fotoğraf seçimi henüz tamamlanmadı. Link: {link}'
    },
    design_ready: {
        label: 'Tasarım Onayı Bekliyor',
        text: 'Merhaba {musteri}, albüm tasarımınız hazır. Onayınız için galerinizden kontrol edebilirsiniz: {link}'
    },
    payment_reminder: {
        label: 'Bakiye / Ödeme Hatırlatma',
        text: 'Merhaba {musteri}, {tarih} tarihli çekiminizden kalan bakiye: {kalan}. Teşekkür ederiz.'
    }
};

let waConfirmCustomerId = null;

function getWaTemplates() {
    try {
        const saved = JSON.parse(localStorage.getItem(WA_TEMPLATES_STORAGE_KEY) || 'null');
        if (saved && typeof saved === 'object') return { ...DEFAULT_WA_TEMPLATES, ...saved };
    } catch (_) {}
    return { ...DEFAULT_WA_TEMPLATES };
}

function renderWaTemplatesEditor() {
    const wrap = document.getElementById('waTemplatesEditor');
    if (!wrap) return;
    const tpls = getWaTemplates();
    wrap.innerHTML = Object.entries(tpls).map(([key, item]) => `
        <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <label class="block text-xs font-bold text-slate-800">${escapeHtml(item.label)}</label>
            <textarea data-wa-tpl="${escapeHtml(key)}" rows="4" class="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs outline-none focus:border-emerald-500">${escapeHtml(item.text)}</textarea>
        </div>
    `).join('');
}

function saveWaTemplates() {
    const tpls = getWaTemplates();
    document.querySelectorAll('[data-wa-tpl]').forEach(el => {
        const k = el.getAttribute('data-wa-tpl');
        if (tpls[k]) tpls[k].text = el.value;
    });
    localStorage.setItem(WA_TEMPLATES_STORAGE_KEY, JSON.stringify(tpls));
    showToast('WhatsApp şablonları kaydedildi.', 'check-circle');
}

function applyWaVariables(templateText, c) {
    if (!c) return templateText || '';
    const kalan = Math.max(0, Number(c.price || 0) - Number(c.paid || 0));
    const link = buildCustomerInviteLink(c.username);
    const map = {
        '{musteri}': c.name || '',
        '{tarih}': c.date || '',
        '{saat}': c.time || '',
        '{mekan}': c.venue || '',
        '{link}': link,
        '{pin}': c.pin || '(Mevcut PIN)',
        '{kalan}': formatMoney(kalan),
        '{kota}': String(c.quota || 0),
        '{secilen}': String((c.selected || []).length)
    };
    let out = String(templateText || '');
    Object.entries(map).forEach(([k, v]) => {
        out = out.split(k).join(v);
    });
    return out;
}

function openWaConfirmModal(customerId, templateKey = 'gallery_ready', customText = '') {
    const c = customers.find(x => x.id === customerId);
    if (!c) return;
    waConfirmCustomerId = customerId;
    const tpls = getWaTemplates();
    const sel = document.getElementById('waConfirmTemplateSelect');
    if (sel) {
        sel.innerHTML = Object.entries(tpls).map(([k, item]) =>
            `<option value="${escapeHtml(k)}" ${k === templateKey ? 'selected' : ''}>${escapeHtml(item.label)}</option>`
        ).join('');
    }
    const rawPhone = String(c.phone || '').replace(/\D+/g, '');
    const normalizedPhone = rawPhone.startsWith('0') ? '9' + rawPhone : (rawPhone.startsWith('90') || !rawPhone ? rawPhone : '90' + rawPhone);
    const phoneEl = document.getElementById('waConfirmPhone');
    if (phoneEl) phoneEl.value = normalizedPhone;
    const msgEl = document.getElementById('waConfirmMessage');
    if (msgEl) {
        const base = customText || (tpls[templateKey]?.text || '');
        msgEl.value = applyWaVariables(base, c);
    }
    document.getElementById('waConfirmModal')?.classList.remove('hidden');
    lucide.createIcons();
}

function onChangeWaConfirmTemplate() {
    const c = customers.find(x => x.id === waConfirmCustomerId);
    const sel = document.getElementById('waConfirmTemplateSelect');
    const msgEl = document.getElementById('waConfirmMessage');
    if (!c || !sel || !msgEl) return;
    const tpls = getWaTemplates();
    msgEl.value = applyWaVariables(tpls[sel.value]?.text || '', c);
}

function confirmAndOpenWhatsApp() {
    const phone = String(document.getElementById('waConfirmPhone')?.value || '').replace(/\D+/g, '');
    const message = String(document.getElementById('waConfirmMessage')?.value || '').trim();
    if (!phone) return showToast('Lütfen geçerli bir telefon numarası girin.', 'alert-circle');
    if (!message) return showToast('Mesaj boş olamaz.', 'alert-circle');
    const url = `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`;
    sendWa(url);
    closeModal('waConfirmModal');
    showToast('Mesaj gönderim sırasına alındı.', 'check-circle');
}

function renderWhatsappTemplates() {
    const sec = document.getElementById('sec-whatsapp');
    if (!sec || document.getElementById('waTemplatesCard')) return;
    const div = document.createElement('div');
    div.id = 'waTemplatesCard';
    div.className = 'bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3';
    div.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
                <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2"><i data-lucide="message-square" class="w-4 h-4 text-emerald-600"></i> Hazır WhatsApp Mesaj Şablonları</h3>
                <p class="text-[11px] text-slate-500 mt-0.5">Kullanılabilir değişkenler: <code>{musteri}</code>, <code>{tarih}</code>, <code>{saat}</code>, <code>{mekan}</code>, <code>{link}</code>, <code>{pin}</code>, <code>{kalan}</code>, <code>{kota}</code>, <code>{secilen}</code></p>
            </div>
            <button type="button" onclick="saveWaTemplates()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Şablonları Kaydet</button>
        </div>
        <div id="waTemplatesEditor" class="grid grid-cols-1 md:grid-cols-2 gap-3"></div>
    `;
    sec.appendChild(div);
    renderWaTemplatesEditor();
}

function handleQuickSearch(val) {
    const dd = document.getElementById('quickSearchDropdown');
    const q = val.trim().toLowerCase();
    if (!q) return dd.classList.add('hidden');
    const hits = customers.filter(c => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q));
    dd.innerHTML = hits.length ? hits.map(c => `<button onclick="openCustomerDetail(${c.id});document.getElementById('quickSearchDropdown').classList.add('hidden')" class="w-full text-left px-4 py-2.5 hover:bg-brand-50 text-xs font-bold">${escapeHtml(c.name)} <span class="font-normal text-slate-400">(${escapeHtml(c.status)})</span></button>`).join('') : `<div class="px-4 py-3 text-xs text-slate-400">Sonuç yok.</div>`;
    dd.classList.remove('hidden');
}
// Yeni bildirimleri 30 saniyede bir kontrol et
setInterval(async () => {
    if ((AUTH_ROLE !== 'admin' && AUTH_ROLE !== 'staff') || document.hidden) return;
    const known = new Set(notifications.map(n => n.id));
    await loadStateFromBackend();
    renderDashboard();
    renderNotifications();
    const fresh = notifications.find(n => !known.has(n.id));
    if (fresh) showToast('Yeni bildirim: ' + fresh.title, 'bell');
}, 30000);
