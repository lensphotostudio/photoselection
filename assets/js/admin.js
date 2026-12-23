function toggleSidebar(open) {
    document.getElementById('adminSidebar').classList.toggle('-translate-x-full', !open);
    document.getElementById('sidebarOverlay').classList.toggle('hidden', !open);
}

function setAdminSection(sec) {
    document.querySelectorAll('.admin-section').forEach(el => el.classList.add('hidden'));
    document.getElementById('sec-' + sec)?.classList.remove('hidden');
    document.querySelectorAll('.admin-nav-btn').forEach(b => {
        const act = b.getAttribute('data-nav') === sec;
        b.className = act ? 'admin-nav-btn w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition bg-brand-50 text-brand-700' : 'admin-nav-btn w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition text-slate-600 hover:bg-slate-50';
    });
    const titles = {
        dashboard: 'Genel Bakış',
        notifications: 'Akıllı Bildirimler',
        calendar: 'Takvim & Çakışma',
        customers: 'Müşteriler & Galeriler',
        packages: 'Paketler',
        accounting: 'Muhasebe & Gider',
        whatsapp: 'WhatsApp & Ayarlar'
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
    const headers = ['ID', 'Müşteri Adı', 'Kullanıcı Adı', 'Telefon', 'Tür', 'Tarih', 'Saat', 'Aşama', 'Paket', 'Kota', 'Toplam Ücret', 'Alınan', 'Kalan', 'Kapak Kodu', 'Kanvas Kodu'];
    const rows = customers.map(c => [
        c.id, c.name, c.username, c.phone, c.type, c.date, c.time, c.status, c.packageName, c.quota,
        c.price, c.paid, Math.max(0, (c.price || 0) - (c.paid || 0)), c.coverCode || '', c.canvasCode || ''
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
    return `https://wa.me/${p}?text=${encodeURIComponent(text || '')}`;
}

function getStatusBadgeClass(status) {
    const map = {
        'Rezervasyon alındı': 'bg-slate-100 text-slate-700',
        'Fotoğraflar yüklendi': 'bg-sky-50 text-sky-700 border border-sky-200',
        'Müşteri seçim yapıyor': 'bg-amber-50 text-amber-700 border border-amber-200',
        'Seçim tamamlandı': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        'Düzenleme yapılıyor': 'bg-brand-50 text-brand-700 border border-brand-200',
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
    document.getElementById('dashboardUpcomingEvents').innerHTML = customers.length ? customers.slice(0, 6).map(c => `<div onclick="openCustomerDetail(${c.id})" class="p-3 rounded-xl border border-slate-100 hover:bg-brand-50/40 cursor-pointer flex items-center justify-between gap-2"><div><div class="text-xs font-bold text-slate-900">${escapeHtml(c.name)}</div><div class="text-[11px] text-slate-500">${escapeHtml(c.date)} • ${escapeHtml(c.time)} • ${escapeHtml(c.venue || 'Mekân belirtilmedi')}</div></div><span class="text-[10px] font-bold px-2 py-1 rounded-lg ${getStatusBadgeClass(c.status)}">${escapeHtml(c.status)}</span></div>`).join('') : `<div class="text-xs text-slate-400 py-4 text-center">Henüz kayıtlı organizasyon yok.</div>`;
}

function setNotifFilter(f) { notifFilter = f; renderNotifications(); }
function renderNotifications() {
    const list = notifFilter === 'all' ? notifications : notifications.filter(n => n.level === notifFilter);
    document.getElementById('notificationsList').innerHTML = list.length ? list.map(n => `<div class="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><div class="text-sm font-bold text-slate-900">${escapeHtml(n.title)}</div><div class="text-xs text-slate-500">${escapeHtml(n.customer)} — ${escapeHtml(n.desc)}</div></div>${n.sent ? '<span class="text-xs font-bold text-emerald-600 shrink-0">Gönderildi</span>' : `<button onclick="sendNotifWhatsapp(${n.id})" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0">Onayla &amp; wa.me Aç</button>`}</div>`).join('') : `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">Bildirim bulunamadı.</div>`;
}
async function sendNotifWhatsapp(id) {
    const res = await apiFetch(`/api/notifications/${id}/approve-whatsapp`, { method: 'POST' });
    if (!res.ok) return showToast('Onay başarısız.', 'alert-circle');
    const d = await res.json();
    if (d.whatsapp_web_url) window.open(d.whatsapp_web_url, '_blank', 'noopener,noreferrer');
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
        const waMsg = `Merhaba ${c.name}, Lens Fotoğrafçılık galeri durumunuz: ${c.status}.`;
        return `<tr class="hover:bg-slate-50/80">
            <td class="py-3 px-4"><div class="font-bold text-slate-900">${escapeHtml(c.name)}</div><div class="text-[11px] text-slate-500 font-mono">${escapeHtml(c.type)} • ${escapeHtml(c.username)} • ${escapeHtml(c.phone)}</div></td>
            <td class="py-3 px-4"><span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${c.loggedIn ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${c.loggedIn ? 'Giriş Yapıldı' : 'Bekliyor'}</span></td>
            <td class="py-3 px-4"><span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${getStatusBadgeClass(c.status)}">${escapeHtml(c.status)}</span></td>
            <td class="py-3 px-4 text-xs">${escapeHtml(c.packageName)}<div class="text-[10px] text-slate-400">Kota: ${c.quota}</div></td>
            <td class="py-3 px-4 text-xs"><div class="font-bold text-slate-900">${formatMoney(c.price)}</div><div class="text-[10px] font-semibold ${rem > 0 ? 'text-amber-600' : 'text-emerald-600'}">${rem > 0 ? 'Kalan: ' + formatMoney(rem) : 'Ödendi'}</div></td>
            <td class="py-3 px-4 text-right whitespace-nowrap">
                ${c.phone ? `<a href="${getWhatsappLink(c.phone, waMsg)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold mr-1">WA</a>` : ''}
                <button onclick="openCustomerDetail(${c.id})" class="px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold">Detay</button>
            </td>
        </tr>`;
    }).join('') : `<tr><td colspan="6" class="py-8 text-center text-xs text-slate-400">Kayıtlı müşteri bulunamadı.</td></tr>`;
}

function openCustomerDetail(id) {
    const c = customers.find(x => x.id === id);
    if (!c) return;
    const rem = Math.max(0, (c.price || 0) - (c.paid || 0));
    const statuses = [
        'Rezervasyon alındı',
        'Fotoğraflar yüklendi',
        'Müşteri seçim yapıyor',
        'Seçim tamamlandı',
        'Düzenleme yapılıyor',
        'Teslim edildi'
    ];
    document.getElementById('cdName').textContent = c.name;
    document.getElementById('cdTypeBadge').textContent = c.type;
    document.getElementById('cdLoginBadge').textContent = c.loggedIn ? 'Giriş Yapıldı' : 'Henüz Girmedi';
    document.getElementById('cdLoginBadge').className = `text-[11px] font-bold px-2.5 py-0.5 rounded-full ${c.loggedIn ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`;
    document.getElementById('cdSubMeta').textContent = `${c.username} • ${c.phone || 'Telefon yok'} • ${c.date} ${c.time}`;

    const designCount = (c.designPages || []).length;
    const waText = `Merhaba ${c.name}, Lens Fotoğrafçılık galeri bilgileriniz:\nKullanıcı Adı: ${c.username}\nDurum: ${c.status}`;
    document.getElementById('customerDetailBody').innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div class="text-xs font-bold text-slate-900">Aşama &amp; Erişim Kontrolü</div>
                <select id="cdStatusSelect" class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">
                    ${statuses.map(s => `<option value="${s}" ${c.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
                <div class="flex flex-wrap items-center gap-3 pt-1">
                    <label class="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><input id="cdLockedCheck" type="checkbox" ${c.locked ? 'checked' : ''}> Seçimi Kilitle</label>
                    <label class="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><input id="cdSelectionCheck" type="checkbox" ${c.selectionEnabled ? 'checked' : ''}> Seçim Açık</label>
                    <label class="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><input id="cdDownloadCheck" type="checkbox" ${c.downloadEnabled ? 'checked' : ''}> İndirme Açık</label>
                </div>
                <div class="flex gap-2 pt-1">
                    <input id="cdNewPinInput" type="text" placeholder="Yeni PIN (opsiyonel)" class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono">
                    <button type="button" onclick="saveCustomerDetailChanges(${c.id})" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold">Kaydet</button>
                </div>
            </div>

            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div class="text-xs font-bold text-slate-900">Ödeme / Bakiye Özeti</div>
                <div class="grid grid-cols-3 gap-2 text-center">
                    <div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500">Toplam</div><div class="text-xs font-extrabold text-slate-900">${formatMoney(c.price)}</div></div>
                    <div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500">Alınan</div><div class="text-xs font-extrabold text-emerald-600">${formatMoney(c.paid)}</div></div>
                    <div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500">Kalan</div><div class="text-xs font-extrabold text-amber-600">${formatMoney(rem)}</div></div>
                </div>
                <div class="flex gap-2 pt-1">
                    <input id="cdAddPaymentInput" type="number" min="0" placeholder="Yeni ödeme tutarı (₺)" class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs">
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
        </div>

        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div class="text-xs font-bold text-slate-900">4 TB HDD Klasör Yolu Bağla (Ham / Düzenlenen)</div>
            <div class="flex flex-col sm:flex-row gap-2">
                <input id="hddFolderPathInput" type="text" value="${escapeHtml(c.hddPath || '')}" placeholder="H:\\ALBÜMLER\\2026\\01 AHMET AYSE" class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono">
                <button type="button" onclick="saveCustomerHddPath(${c.id}, 'raw')" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shrink-0">Ham Klasör Tara</button>
                <button type="button" onclick="saveCustomerHddPath(${c.id}, 'edited')" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold shrink-0">Düzenlenen Tara</button>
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

        <div class="flex flex-wrap items-center gap-2 pt-1">
            ${c.phone ? `<a href="${getWhatsappLink(c.phone, waText)}" target="_blank" rel="noopener noreferrer" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">WhatsApp Gönder</a>` : ''}
            <button type="button" onclick="exportSelectionFile(${c.id}, 'txt')" class="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold">Seçilenleri TXT İndir</button>
            <button type="button" onclick="exportSelectionFile(${c.id}, 'csv')" class="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold">Seçilenleri CSV İndir</button>
            <button type="button" onclick="deleteCustomer(${c.id})" class="ml-auto px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold">Müşteriyi Sil</button>
        </div>
    `;
    document.getElementById('customerDetailModal').classList.remove('hidden');
    lucide.createIcons();
}

function closeCustomerDetail() { document.getElementById('customerDetailModal').classList.add('hidden'); }

async function saveCustomerDetailChanges(customerId) {
    const payload = {
        status: document.getElementById('cdStatusSelect').value,
        locked: document.getElementById('cdLockedCheck').checked,
        selection_enabled: document.getElementById('cdSelectionCheck').checked,
        download_enabled: document.getElementById('cdDownloadCheck').checked
    };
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
    showToast(`${d.count} fotoğraf (${stage}) işlendi.`, 'check-circle');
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
        has_drone: document.getElementById('evDrone').checked,
        has_jib: document.getElementById('evJib').checked,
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
            </div>
            <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span class="text-xs font-bold text-brand-600">Kota: ${p.quota}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${p.selectionEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${p.selectionEnabled ? 'Seçim Açık' : 'Seçimsiz'}</span>
            </div>
        </div>
    `).join('');
}

function openNewPackageModal() { document.getElementById('newPackageModal').classList.remove('hidden'); }
async function saveNewPackage(e) {
    e.preventDefault();
    const res = await apiFetch('/api/packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: document.getElementById('pkName').value.trim(),
            description: document.getElementById('pkDesc').value.trim(),
            quota: Number(document.getElementById('pkQuota').value || 0),
            selection_enabled: document.getElementById('pkSelection').checked
        })
    });
    if (!res.ok) return showToast('Paket eklenemedi.', 'alert-circle');
    closeModal('newPackageModal');
    await loadStateFromBackend();
    renderPackages();
    showToast('Paket eklendi.', 'check-circle');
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

function renderWhatsappTemplates() {
    const sec = document.getElementById('sec-whatsapp');
    if (!sec || document.getElementById('waTemplatesCard')) return;
    const templates = [
        { title: 'Rezervasyon Onayı', text: 'Merhaba {MUSTERI}, Lens Fotoğrafçılık rezervasyonunuz onaylanmıştır. Çekim gününüzde görüşmek üzere!' },
        { title: 'Fotoğraflar Yüklendi', text: 'Merhaba {MUSTERI}, fotoğraflarınız online galerinize yüklendi. Kullanıcı adınız ve PIN kodunuzla seçim yapabilirsiniz.' },
        { title: 'Seçim Hatırlatma', text: 'Merhaba {MUSTERI}, albüm fotoğraf seçiminizi tamamlamanızı rica ederiz. Sorunuz olursa bize yazabilirsiniz.' },
        { title: 'Albüm Teslime Hazır', text: 'Merhaba {MUSTERI}, albüm ve baskılarınız hazır! Stüdyomuzdan teslim alabilirsiniz.' }
    ];
    const div = document.createElement('div');
    div.id = 'waTemplatesCard';
    div.className = 'bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3';
    div.innerHTML = `
        <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2"><i data-lucide="message-square" class="w-4 h-4 text-emerald-600"></i> Hazır WhatsApp Mesaj Şablonları</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${templates.map(t => `<div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"><div class="text-xs font-bold text-slate-900">${t.title}</div><p class="text-[11px] text-slate-600 leading-relaxed">${t.text}</p><button type="button" onclick="copyText('${t.text.replace(/'/g, "\\'")}', 'Şablon kopyalandı')" class="px-3 py-1 rounded-lg bg-white border border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 text-[11px] font-bold">Kopyala</button></div>`).join('')}
        </div>
    `;
    sec.appendChild(div);
}

function handleQuickSearch(val) {
    const dd = document.getElementById('quickSearchDropdown');
    const q = val.trim().toLowerCase();
    if (!q) return dd.classList.add('hidden');
    const hits = customers.filter(c => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q));
    dd.innerHTML = hits.length ? hits.map(c => `<button onclick="openCustomerDetail(${c.id});document.getElementById('quickSearchDropdown').classList.add('hidden')" class="w-full text-left px-4 py-2.5 hover:bg-brand-50 text-xs font-bold">${escapeHtml(c.name)} <span class="font-normal text-slate-400">(${escapeHtml(c.status)})</span></button>`).join('') : `<div class="px-4 py-3 text-xs text-slate-400">Sonuç yok.</div>`;
    dd.classList.remove('hidden');
}