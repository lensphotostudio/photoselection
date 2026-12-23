function getClient() { return customers.find(c => c.id === currentCustomerId) || null; }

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
        grid.innerHTML = pages.length ? pages.map((pg, idx) => `
            <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-700">Sayfa ${idx + 1}</div>
                <img src="${pg.url || ''}" alt="Tasarım Sayfası ${idx + 1}" class="w-full h-56 object-cover">
            </div>
        `).join('') : `<div class="col-span-full p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-400">Albüm tasarım önizlemesi henüz yüklenmedi. Hazır olduğunda burada görünecektir.</div>`;
    }
    const approveBtn = document.getElementById('approveDesignBtn');
    if (approveBtn) {
        approveBtn.disabled = Boolean(isGuestMode || c.designApproved);
        approveBtn.textContent = c.designApproved ? 'Tasarım Onaylandı' : 'Tasarımı Onayla';
    }
}

function renderClientGallery() {
    const c = getClient();
    if (!c) return;
    document.getElementById('clientCoupleName').textContent = c.name;
    document.getElementById('clientEventTypeBadge').textContent = c.type;
    document.getElementById('clientPackageSummary').textContent = c.packageName;
    document.getElementById('clientQuotaUsed').textContent = (c.selected || []).length;
    document.getElementById('clientQuotaMax').textContent = c.quota;
    document.getElementById('bottomQuotaText').textContent = `${(c.selected || []).length} / ${c.quota}`;
    document.getElementById('clientQuotaBar').style.width = `${c.quota > 0 ? Math.min(100, ((c.selected || []).length / c.quota) * 100) : 0}%`;

    const canEdit = !c.locked && !isGuestMode;
    const visible = activeCustomerPhotos.map((p, idx) => ({ p, idx })).filter(({ p }) => {
        if (clientPhotoFilter === 'selected') return (c.selected || []).includes(p.code);
        if (clientPhotoFilter === 'noted') return (c.notes || []).some(n => n.code === p.code);
        return true;
    });

    document.getElementById('clientPhotosGrid').innerHTML = visible.length ? visible.map(({ p, idx }) => {
        const isSel = (c.selected || []).includes(p.code);
        const hasNote = (c.notes || []).some(n => n.code === p.code);
        return `<div class="bg-white rounded-2xl overflow-hidden border ${isSel ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-slate-200'} shadow-sm">
            <div onclick="openLightbox(${idx})" class="relative aspect-[4/3] bg-slate-100 cursor-zoom-in overflow-hidden">
                <img src="${p.url}" alt="${escapeHtml(p.filename)}" loading="lazy" decoding="async" class="w-full h-full object-cover">
                ${hasNote ? '<span class="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">Notlu</span>' : ''}
            </div>
            <div class="p-3 flex items-center justify-between gap-2">
                <span class="font-mono text-xs font-bold text-slate-700 truncate">${escapeHtml(p.filename)}</span>
                ${canEdit ? `<button onclick="toggleClientPhoto('${escapeHtml(p.code)}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold ${isSel ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">${isSel ? 'Seçildi' : 'Seç'}</button>` : ''}
            </div>
        </div>`;
    }).join('') : `<div class="col-span-full p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-400">Görüntülenecek fotoğraf bulunamadı.</div>`;

    document.getElementById('clientBottomBar').classList.toggle('hidden', isGuestMode || !c.selectionEnabled);
    document.getElementById('completeSelectionBtn').disabled = c.locked || isGuestMode;
    const gCodes = c.guestCodes || [];
    document.getElementById('guestCountBadge').textContent = `${gCodes.length} / 5 kod oluşturuldu`;
    document.getElementById('createGuestCodeBtn').disabled = isGuestMode || gCodes.length >= 5;
    document.getElementById('guestCodesList').innerHTML = gCodes.map(code => `<div class="p-4 rounded-2xl bg-white border border-slate-200 flex items-center justify-between"><span class="font-mono text-sm font-bold text-brand-700">${escapeHtml(code)}</span><button onclick="copyText('${escapeHtml(code)}','Kopyalandı')" class="px-3 py-1 rounded-lg bg-brand-50 text-brand-700 text-xs font-bold">Kopyala</button></div>`).join('');
    renderClientExtraTabs();
    lucide.createIcons();
}

async function persistClientSelection(finalize = false) {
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
    if (!res.ok) return showToast('Seçim kaydedilemedi.', 'alert-circle');
    const d = await res.json();
    if (d.lock_timer_end) c.lockTimerEnd = d.lock_timer_end;
    if (finalize) showToast('Seçiminiz gönderildi (15 dk düzenleme süresi).', 'check-circle');
}

function toggleClientPhoto(code) {
    const c = getClient();
    if (!c || c.locked || isGuestMode) return;
    c.selected = c.selected || [];
    const i = c.selected.indexOf(code);
    if (i >= 0) c.selected.splice(i, 1);
    else {
        if (c.quota > 0 && c.selected.length >= c.quota) return showToast(`Kota (${c.quota}) doldu.`, 'alert-circle');
        c.selected.push(code);
    }
    renderClientGallery();
    persistClientSelection(false);
}

function completeClientSelection() { persistClientSelection(true); }

function openLightbox(idx) {
    lightboxIndex = idx;
    const p = activeCustomerPhotos[idx];
    if (!p) return;
    document.getElementById('lbImage').src = p.url;
    document.getElementById('lbPhotoCode').textContent = p.filename;
    document.getElementById('lbCounter').textContent = `${idx + 1} / ${activeCustomerPhotos.length}`;
    document.getElementById('lbControlsWrap').classList.toggle('hidden', isGuestMode);
    const c = getClient();
    const nObj = (c?.notes || []).find(n => n.code === p.code);
    document.getElementById('lbNoteInput').value = nObj ? nObj.text : '';
    document.getElementById('lightboxModal').classList.remove('hidden');
}

function closeLightbox() { document.getElementById('lightboxModal').classList.add('hidden'); }
function navLightbox(dir) { if (activeCustomerPhotos.length) openLightbox((lightboxIndex + dir + activeCustomerPhotos.length) % activeCustomerPhotos.length); }
function toggleLightboxSelect() { const p = activeCustomerPhotos[lightboxIndex]; if (p) toggleClientPhoto(p.code); }

function saveLightboxNote() {
    const c = getClient();
    const p = activeCustomerPhotos[lightboxIndex];
    if (!c || !p || c.locked || isGuestMode) return;
    const txt = document.getElementById('lbNoteInput').value.trim();
    c.notes = (c.notes || []).filter(n => n.code !== p.code);
    if (txt) c.notes.push({ code: p.code, text: txt, done: false });
    renderClientGallery();
    persistClientSelection(false);
    showToast('Not kaydedildi.', 'check-circle');
}

async function triggerZipDownload(onlySelected = false) {
    if (!currentCustomerId) return;
    const res = await apiFetch(`/api/customers/${currentCustomerId}/photos/download-zip?stage=edited&only_selected=${onlySelected}`);
    if (!res.ok) return showToast('ZIP indirilemedi.', 'alert-circle');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = onlySelected ? 'secilen_fotograflar.zip' : 'tum_fotograflar.zip';
    a.click();
    URL.revokeObjectURL(url);
}

async function generateGuestInvite() {
    const c = getClient();
    if (!c || isGuestMode) return;
    const res = await apiFetch(`/api/customers/${c.id}/guest-codes`, { method: 'POST' });
    if (!res.ok) return showToast('Davet kodu oluşturulamadı.', 'alert-circle');
    await loadStateFromBackend();
    renderClientGallery();
}

function approveClientDesign() {
    const c = getClient();
    if (!c || isGuestMode) return;
    c.designApproved = true;
    apiFetch(`/api/customers/${c.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ design_approved: true })
    });
    renderClientExtraTabs();
    showToast('Albüm tasarımı onaylandı.', 'check-circle');
}