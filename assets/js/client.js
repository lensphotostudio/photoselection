function getClient() { return customers.find(c => c.id === currentCustomerId) || null; }

let lockCountdownInterval = null;

function startLockCountdown(lockTimerEnd) {
    const badge = document.getElementById('bottomLockCountdown');
    if (lockCountdownInterval) clearInterval(lockCountdownInterval);
    if (!lockTimerEnd) {
        if (badge) badge.classList.add('hidden');
        return;
    }
    const update = () => {
        const diff = Math.max(0, lockTimerEnd - Date.now());
        if (!badge) return;
        if (diff <= 0) {
            badge.classList.remove('hidden');
            badge.textContent = 'Seçim kilitlendi';
            clearInterval(lockCountdownInterval);
            return;
        }
        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        badge.classList.remove('hidden');
        badge.textContent = `Düzenleme süresi: ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };
    update();
    lockCountdownInterval = setInterval(update, 1000);
}

function setClientTab(tab) {
    document.querySelectorAll('.ctab-panel').forEach(p => p.classList.add('hidden'));
    document.getElementById('ctab-' + tab)?.classList.remove('hidden');
    document.querySelectorAll('.ctab-btn').forEach(b => {
        const act = b.getAttribute('data-ctab') === tab;
        b.className = act ? 'ctab-btn shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold bg-brand-600 text-white' : 'ctab-btn shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200';
    });
    renderClientExtraTabs();
    lucide.createIcons();
}

function setClientPhotoFilter(f) {
    clientPhotoFilter = f;
    renderClientGallery();
}

function openClientGallery() {
    document.getElementById('maintenanceScreen').classList.add('hidden');
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('adminApp').classList.add('hidden');
    document.getElementById('clientApp').classList.remove('hidden');

    // Alt bara canlı geri sayım rozeti ekle (yoksa)
    const bottomBar = document.querySelector('#clientBottomBar > div');
    if (bottomBar && !document.getElementById('bottomLockCountdown')) {
        const span = document.createElement('span');
        span.id = 'bottomLockCountdown';
        span.className = 'hidden px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold';
        bottomBar.insertBefore(span, document.getElementById('completeSelectionBtn'));
    }

    setClientTab('photos');
    renderClientGallery();
}

function renderClientExtraTabs() {
    const c = getClient();
    if (!c) return;
    const designPanel = document.getElementById('ctab-design');
    if (designPanel && !document.getElementById('clientDesignPreviewGrid')) {
        const wrap = document.createElement('div');
        wrap.id = 'clientDesignPreviewGrid';
        wrap.className = 'grid grid-cols-1 md:grid-cols-2 gap-4';
        designPanel.appendChild(wrap);
    }
    const grid = document.getElementById('clientDesignPreviewGrid');
    if (grid) {
        const pages = c.designPages || [];
        const tokenParam = AUTH_TOKEN ? `?token=${encodeURIComponent(AUTH_TOKEN)}` : '';
        grid.innerHTML = pages.length ? pages.map((pg, idx) => {
            const url = pg.url || `${API_BASE}/api/customers/${c.id}/design-pages/${encodeURIComponent(pg.filename)}/preview${tokenParam}`;
            return `
            <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>Sayfa ${idx + 1}</span>
                    <span class="font-mono text-[10px] text-slate-400">${escapeHtml(pg.title || pg.filename || '')}</span>
                </div>
                <img src="${url}" alt="Tasarım Sayfası ${idx + 1}" loading="lazy" decoding="async" class="w-full h-64 object-cover bg-slate-100">
            </div>`;
        }).join('') : `<div class="col-span-full p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-400">Albüm tasarım önizlemesi henüz yüklenmedi. Hazır olduğunda burada görünecektir.</div>`;
    }
    const approveBtn = document.getElementById('approveDesignBtn');
    if (approveBtn) {
        approveBtn.disabled = Boolean(isGuestMode || c.designApproved);
        approveBtn.textContent = c.designApproved ? 'Tasarım Onaylandı' : 'Tasarımı Onayla';
    }
    renderGuestCodes();
}

function renderClientGallery() {
    const c = getClient();
    if (!c) return;
    const selectedCount = (c.selected || []).length;
    const extraCount = c.quota > 0 ? Math.max(0, selectedCount - c.quota) : 0;

    document.getElementById('clientCoupleName').textContent = c.name;
    document.getElementById('clientEventTypeBadge').textContent = c.type;
    document.getElementById('clientPackageSummary').textContent = c.packageName;
    document.getElementById('clientQuotaUsed').textContent = selectedCount;
    document.getElementById('clientQuotaMax').textContent = c.quota;
    document.getElementById('bottomQuotaText').innerHTML = extraCount > 0
        ? `${selectedCount} / ${c.quota} <span class="text-rose-600 font-bold">(+${extraCount} Ekstra)</span>`
        : `${selectedCount} / ${c.quota}`;
    document.getElementById('clientQuotaBar').style.width = `${c.quota > 0 ? Math.min(100, (selectedCount / c.quota) * 100) : 0}%`;
    document.getElementById('clientQuotaBar').className = extraCount > 0 ? 'h-full bg-rose-500 rounded-full transition-all' : 'h-full bg-brand-600 rounded-full transition-all';

    startLockCountdown(c.lockTimerEnd);

    const canEdit = !c.locked && !isGuestMode;
    const visible = activeCustomerPhotos.map((p, idx) => ({ p, idx })).filter(({ p }) => {
        if (clientPhotoFilter === 'selected') return (c.selected || []).includes(p.code);
        if (clientPhotoFilter === 'noted') return (c.notes || []).some(n => n.code === p.code);
        return true;
    });

    document.getElementById('clientPhotosGrid').innerHTML = visible.length ? visible.map(({ p, idx }) => {
        const isSel = (c.selected || []).includes(p.code);
        const hasNote = (c.notes || []).some(n => n.code === p.code);
        const isCover = c.coverCode === p.code;
        const isCanvas = c.canvasCode === p.code;
        return `<div class="bg-white rounded-2xl overflow-hidden border ${isSel ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-slate-200'} shadow-sm">
            <div onclick="openLightbox(${idx})" class="relative aspect-[4/3] bg-slate-100 cursor-zoom-in overflow-hidden">
                <img src="${p.url}" alt="${escapeHtml(p.filename)}" loading="lazy" decoding="async" class="w-full h-full object-cover">
                <div class="absolute top-2 left-2 flex flex-wrap gap-1">
                    ${hasNote ? '<span class="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">Notlu</span>' : ''}
                    ${isCover ? '<span class="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">Kapak</span>' : ''}
                    ${isCanvas ? '<span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">Kanvas</span>' : ''}
                </div>
            </div>
            <div class="p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-xs font-bold text-slate-700 truncate">${escapeHtml(p.filename)}</span>
                    ${canEdit ? `<button onclick="toggleClientPhoto('${escapeHtml(p.code)}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold ${isSel ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">${isSel ? 'Seçildi' : 'Seç'}</button>` : ''}
                </div>
                ${canEdit ? `
                <div class="flex items-center gap-1.5 pt-1 border-t border-slate-100">
                    <button type="button" onclick="toggleCoverOrCanvas('${escapeHtml(p.code)}', 'cover')" class="flex-1 py-1 rounded-lg text-[10px] font-bold border transition ${isCover ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-indigo-50'}">Albüm Kapağı</button>
                    <button type="button" onclick="toggleCoverOrCanvas('${escapeHtml(p.code)}', 'canvas')" class="flex-1 py-1 rounded-lg text-[10px] font-bold border transition ${isCanvas ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50'}">Kanvas Tablo</button>
                </div>` : ''}
            </div>
        </div>`;
    }).join('') : `<div class="col-span-full py-12 text-center text-xs text-slate-400">Bu filtrede fotoğraf bulunamadı.</div>`;
}

async function saveSelectionToBackend(finalize = false) {
    const c = getClient();
    if (!c || isGuestMode) return;
    const selectedFilenames = activeCustomerPhotos.filter(p => (c.selected || []).includes(p.code)).map(p => p.filename);
    const res = await apiFetch(`/api/customers/${c.id}/selection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            selected_filenames: selectedFilenames,
            cover_code: c.coverCode || '',
            canvas_code: c.canvasCode || '',
            notes: c.notes || [],
            finalize
        })
    });
    if (res.ok) {
        const d = await res.json();
        if (d.lock_timer_end) c.lockTimerEnd = d.lock_timer_end;
        if (finalize) {
            showToast('Seçiminiz tamamlandı! 15 dakikalık düzenleme süresi başladı.', 'check-circle');
            startLockCountdown(c.lockTimerEnd);
        }
    }
}

async function toggleClientPhoto(code) {
    const c = getClient();
    if (!c || c.locked || isGuestMode) return;
    c.selected = c.selected || [];
    const idx = c.selected.indexOf(code);
    if (idx >= 0) {
        c.selected.splice(idx, 1);
    } else {
        if (c.quota > 0 && c.selected.length >= c.quota) {
            showToast(`Kota doldu (${c.quota}). Bu fotoğraf ekstra olarak eklendi.`, 'alert-triangle');
        }
        c.selected.push(code);
    }
    renderClientGallery();
    await saveSelectionToBackend(false);
}

async function toggleCoverOrCanvas(code, kind) {
    const c = getClient();
    if (!c || c.locked || isGuestMode) return;
    if (kind === 'cover') {
        c.coverCode = c.coverCode === code ? '' : code;
        showToast(c.coverCode ? `${code} albüm kapağı seçildi.` : 'Albüm kapağı kaldırıldı.', 'check-circle');
    } else {
        c.canvasCode = c.canvasCode === code ? '' : code;
        showToast(c.canvasCode ? `${code} kanvas tablo seçildi.` : 'Kanvas seçimi kaldırıldı.', 'check-circle');
    }
    renderClientGallery();
    await saveSelectionToBackend(false);
}

async function completeClientSelection() {
    const c = getClient();
    if (!c || isGuestMode) return;
    await saveSelectionToBackend(true);
    renderClientGallery();
}

async function approveClientDesign() {
    const c = getClient();
    if (!c || isGuestMode) return;
    const res = await apiFetch(`/api/customers/${c.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ design_approved: true })
    });
    if (res.ok) {
        c.designApproved = true;
        renderClientExtraTabs();
        showToast('Albüm tasarımı onaylandı!', 'check-circle');
    }
}

function triggerZipDownload(onlySelected) {
    const c = getClient();
    if (!c) return;
    const tokenParam = AUTH_TOKEN ? `&token=${encodeURIComponent(AUTH_TOKEN)}` : '';
    window.open(`${API_BASE}/api/customers/${c.id}/photos/download-zip?stage=edited&only_selected=${onlySelected}${tokenParam}`, '_blank');
}

function renderGuestCodes() {
    const c = getClient();
    const list = document.getElementById('guestCodesList');
    const badge = document.getElementById('guestCountBadge');
    if (!c || !list) return;
    const codes = c.guestCodes || [];
    if (badge) badge.textContent = `${codes.length} / 5 kod oluşturuldu`;
    list.innerHTML = codes.length ? codes.map(code => `
        <div class="p-4 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-2">
            <span class="font-mono text-sm font-bold text-slate-800">${escapeHtml(code)}</span>
            <button type="button" onclick="copyText('${escapeHtml(code)}', 'Misafir kodu kopyalandı')" class="px-3 py-1 rounded-lg bg-slate-100 hover:bg-brand-50 hover:text-brand-700 text-xs font-bold">Kopyala</button>
        </div>
    `).join('') : `<div class="col-span-full text-xs text-slate-400">Henüz misafir davet kodu oluşturulmadı.</div>`;
}

async function generateGuestInvite() {
    const c = getClient();
    if (!c || isGuestMode) return;
    const res = await apiFetch(`/api/customers/${c.id}/guest-codes`, { method: 'POST' });
    if (!res.ok) return showToast('Maksimum 5 aktif kod oluşturulabilir.', 'alert-circle');
    const d = await res.json();
    c.guestCodes = c.guestCodes || [];
    c.guestCodes.push(d.code);
    renderGuestCodes();
    showToast(`Kod oluşturuldu: ${d.code}`, 'check-circle');
}

function openLightbox(idx) {
    lightboxIndex = idx;
    const p = activeCustomerPhotos[idx];
    const c = getClient();
    if (!p || !c) return;
    document.getElementById('lbImage').src = p.url;
    document.getElementById('lbPhotoCode').textContent = p.filename;
    document.getElementById('lbCounter').textContent = `${idx + 1} / ${activeCustomerPhotos.length}`;
    const noteObj = (c.notes || []).find(n => n.code === p.code);
    document.getElementById('lbNoteInput').value = noteObj ? noteObj.text : '';
    document.getElementById('lightboxModal').classList.remove('hidden');
}

function closeLightbox() { document.getElementById('lightboxModal').classList.add('hidden'); }
function navLightbox(dir) {
    if (!activeCustomerPhotos.length) return;
    openLightbox((lightboxIndex + dir + activeCustomerPhotos.length) % activeCustomerPhotos.length);
}
async function toggleLightboxSelect() {
    const p = activeCustomerPhotos[lightboxIndex];
    if (p) await toggleClientPhoto(p.code);
}
async function saveLightboxNote() {
    const p = activeCustomerPhotos[lightboxIndex];
    const c = getClient();
    if (!p || !c || isGuestMode) return;
    const text = (document.getElementById('lbNoteInput').value || '').trim();
    c.notes = (c.notes || []).filter(n => n.code !== p.code);
    if (text) c.notes.push({ code: p.code, text });
    await saveSelectionToBackend(false);
    renderClientGallery();
    showToast('Not kaydedildi.', 'check-circle');
}