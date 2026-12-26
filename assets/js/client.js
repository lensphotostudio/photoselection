function getClient() { return customers.find(c => c.id === currentCustomerId) || null; }

let clientStage = 'welcome'; // 'welcome' | 'selection' | 'submitted'
let activeNotePhotoCode = '';

function getClientHeroPhotoUrl(c) {
    if (!c || !activeCustomerPhotos.length) return '';
    if (c.heroPhoto) {
        const match = activeCustomerPhotos.find(p => p.filename.toLowerCase() === String(c.heroPhoto).toLowerCase() || p.code === c.heroPhoto);
        if (match) return match.url;
    }
    return activeCustomerPhotos[0].url;
}

function syncClientStageVisibility() {
    const c = getClient();
    const welcomeEl = document.getElementById('clientWelcomeScreen');
    const submittedEl = document.getElementById('clientSubmittedScreen');
    const bottomBar = document.getElementById('clientBottomBar');
    if (!c || !welcomeEl || !submittedEl) return;

    const heroUrl = getClientHeroPhotoUrl(c);
    const heroImg = document.getElementById('clientHeroImage');
    const subThumb = document.getElementById('submittedHeroThumb');
    if (heroImg && heroUrl) {
        heroImg.src = buildHqUrl(heroUrl);
        heroImg.parentElement.style.setProperty('--hero', `url("${buildHqUrl(heroUrl)}")`);
    }
    if (subThumb && heroUrl) subThumb.src = heroUrl;

    const count = (c.selected || []).length;
    document.getElementById('welcomeEventBadge').textContent = c.type || 'Çekim';
    document.getElementById('welcomeCoupleName').textContent = c.name || '';
    document.getElementById('welcomeDateVenue').textContent = `${c.date || ''} ${c.venue ? '• ' + c.venue : ''}`.trim();
    document.getElementById('welcomeQuotaLabel').textContent = `${count} / ${c.quota}`;
    document.getElementById('welcomeQuotaBar').style.width = `${c.quota > 0 ? Math.min(100, (count / c.quota) * 100) : 0}%`;

    document.getElementById('submittedCoupleName').textContent = c.name || '';
    document.getElementById('submittedMeta').textContent = `${c.type || ''} • ${c.date || ''}`;
    document.getElementById('submittedCount').textContent = `Toplam Seçim: ${count} Fotoğraf`;

    document.querySelector('#clientApp > header').classList.toggle('hidden', clientStage !== 'selection');
    const locked = isClientSelectionLocked(c);
    document.getElementById('welcomeState').textContent = locked ? 'Kilitli' : 'Aktif';
    document.getElementById('submittedUnlockBtn').classList.toggle('hidden', isGuestMode || !locked || !c.selectionEnabled);
    const d = new Date(c.date + 'T00:00:00');
    if (c.date && !isNaN(d)) {
        const nice = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
        document.getElementById('welcomeDateVenue').textContent = nice;
        document.getElementById('submittedMeta').textContent = `${c.type} Çekimi • ${nice}`;
    }
    welcomeEl.classList.toggle('hidden', clientStage !== 'welcome');
    submittedEl.classList.toggle('hidden', clientStage !== 'submitted');

    if (clientStage === 'selection') {
        const activeTabBtn = document.querySelector('.ctab-btn.bg-brand-600');
        const activeTab = activeTabBtn ? activeTabBtn.getAttribute('data-ctab') : 'photos';
        document.querySelectorAll('.ctab-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById('ctab-' + activeTab)?.classList.remove('hidden');
        bottomBar?.classList.remove('hidden');
    } else {
        document.querySelectorAll('.ctab-panel').forEach(p => p.classList.add('hidden'));
        bottomBar?.classList.add('hidden');
    }
    lucide.createIcons();
}

function enterClientSelectionStage() {
    clientStage = 'selection';
    setClientTab('photos');
    syncClientStageVisibility();
}

function returnClientToWelcome() {
    clientStage = 'welcome';
    syncClientStageVisibility();
}

function isClientSelectionLocked(c) {
    if (!c) return true;
    const isCompleted = c.status === 'Seçim tamamlandı';
    const isTimerExpired = Boolean(c.lockTimerEnd && Date.now() >= Number(c.lockTimerEnd));
    return Boolean(c.locked || !c.selectionEnabled || isCompleted || isTimerExpired || c.lockTimerEnd);
}

let lockCountdownInterval = null;
const loadedHqUrls = new Set();
const failedHqUrls = new Set();
const hqPrefetchQueue = [];
let hqPrefetchActive = 0;
const MAX_HQ_CONCURRENCY = 2;
const batchDownloadSelection = new Set();

function buildHqUrl(photoUrl) {
    if (!photoUrl) return '';
    const baseUrl = photoUrl.split('&hq=')[0].split('?hq=')[0];
    return baseUrl.includes('?') ? `${baseUrl}&hq=2` : `${baseUrl}?hq=2`;
}

function enqueueHqPrefetch(hqUrl, highPriority = false) {
    if (!hqUrl || !AUTH_TOKEN || loadedHqUrls.has(hqUrl) || failedHqUrls.has(hqUrl)) return;
    const existingIdx = hqPrefetchQueue.indexOf(hqUrl);
    if (existingIdx !== -1) {
        if (!highPriority) return;
        hqPrefetchQueue.splice(existingIdx, 1);
    }
    if (highPriority) hqPrefetchQueue.unshift(hqUrl);
    else hqPrefetchQueue.push(hqUrl);
    drainHqPrefetchQueue();
}

function drainHqPrefetchQueue() {
    if (!AUTH_TOKEN) {
        clearHqPrefetchQueue();
        return;
    }
    while (hqPrefetchActive < MAX_HQ_CONCURRENCY && hqPrefetchQueue.length > 0) {
        const nextUrl = hqPrefetchQueue.shift();
        if (!nextUrl || loadedHqUrls.has(nextUrl) || failedHqUrls.has(nextUrl)) continue;
        hqPrefetchActive += 1;

        const img = new Image();
        img.decoding = 'async';
        let settled = false;

        const finish = (ok, status = 0) => {
            if (settled) return;
            settled = true;
            hqPrefetchActive = Math.max(0, hqPrefetchActive - 1);
            if (ok) {
                loadedHqUrls.add(nextUrl);
            } else if (status === 401 || status === 403 || !AUTH_TOKEN) {
                clearHqPrefetchQueue();
                return;
            } else {
                failedHqUrls.add(nextUrl);
            }

            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(() => drainHqPrefetchQueue(), { timeout: 400 });
            } else {
                setTimeout(drainHqPrefetchQueue, 80);
            }
        };

        img.onload = () => finish(true, 200);
        img.onerror = async () => {
            try {
                const probe = await fetch(nextUrl, { method: 'HEAD', cache: 'no-store' });
                finish(false, probe.status);
            } catch (_) {
                finish(false, 0);
            }
        };
        img.src = nextUrl;
    }
}

function clearHqPrefetchQueue() {
    hqPrefetchQueue.length = 0;
    hqPrefetchActive = 0;
}

function startLockCountdown(lockTimerEnd) {
    const c = getClient();
    const badge = document.getElementById('bottomLockCountdown');
    if (lockCountdownInterval) clearInterval(lockCountdownInterval);
    if (!lockTimerEnd) {
        if (badge) {
            if (c && c.locked) {
                badge.classList.remove('hidden');
                badge.textContent = 'Seçim kilitlendi';
            } else {
                badge.classList.add('hidden');
            }
        }
        return;
    }
    const update = () => {
        const diff = Math.max(0, Number(lockTimerEnd) - Date.now());
        if (!badge) return;
        if (diff <= 0) {
            badge.classList.remove('hidden');
            badge.textContent = 'Seçim kilitlendi';
            if (c && !c.locked) {
                c.locked = true;
                renderClientGallery();
                updateLightboxSelectButton();
            }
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

function openClientTab(tab) { setClientTab(tab); window.scrollTo(0, 0); }

function setClientTab(tab) {
    if (clientStage !== 'selection') {
        clientStage = 'selection';
        document.getElementById('clientWelcomeScreen').classList.add('hidden');
        document.getElementById('clientSubmittedScreen').classList.add('hidden');
        document.getElementById('clientBottomBar')?.classList.remove('hidden');
        document.querySelector('#clientApp > header').classList.remove('hidden');
    }
    document.querySelectorAll('.ctab-panel').forEach(p => p.classList.add('hidden'));
    document.getElementById('ctab-' + tab)?.classList.remove('hidden');
    document.querySelectorAll('.ctab-btn').forEach(b => {
        const act = b.getAttribute('data-ctab') === tab;
        b.className = act
            ? 'ctab-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-brand-600 text-white'
            : 'ctab-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200';
    });
    if (tab === 'summary') renderClientSummaryTab();
    renderClientExtraTabs();
    lucide.createIcons();
}

function setClientPhotoFilter(f) {
    clientPhotoFilter = f;
    galleryLimit = 40;
    document.querySelectorAll('.pfilter-btn').forEach(b => {
        const act = b.getAttribute('data-pfilter') === f;
        b.className = act
            ? 'pfilter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-brand-600 text-white transition'
            : 'pfilter-btn px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 transition';
    });
    renderClientGallery();
}

function openClientGallery() {
    document.getElementById('maintenanceScreen').classList.add('hidden');
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('adminApp').classList.add('hidden');
    document.getElementById('clientApp').classList.remove('hidden');

    const bottomBar = document.querySelector('#clientBottomBar > div');
    if (bottomBar && !document.getElementById('bottomLockCountdown')) {
        const span = document.createElement('span');
        span.id = 'bottomLockCountdown';
        span.className = 'hidden px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold';
        bottomBar.insertBefore(span, document.getElementById('completeSelectionBtn'));
    }

    const c = getClient();
    clientStage = c && c.status === 'Seçim tamamlandı' ? 'submitted' : 'welcome';
    setClientPhotoFilter('all');
    renderClientGallery();
    syncClientStageVisibility();
}

function renderClientSummaryTab() {
    const c = getClient();
    const wrap = document.getElementById('clientSummaryContent');
    if (!c || !wrap) return;
    const selectedCodes = c.selected || [];
    const notes = c.notes || [];
    const selectedPhotos = activeCustomerPhotos.filter(p => selectedCodes.includes(p.code));

    const cover = selectedPhotos.find(p => p.code === c.coverCode) || selectedPhotos[0];
    wrap.innerHTML = `
        ${cover ? `<button type="button" onclick="openStory()" class="story-hero">
            <img src="${cover.url}" alt="">
            <span><small>${escapeHtml(c.name)}</small><b>Hikâyeniz hazır ✨</b><em>▶ Özetimi oynat</em></span>
        </button>` : '<div class="p-6 rounded-2xl bg-brand-50 text-center text-sm font-bold text-brand-900">Fotoğraf seçtikçe hikâyeniz burada canlanacak ✨</div>'}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="p-4 rounded-2xl bg-brand-50 border border-brand-100">
                <div class="text-[11px] font-semibold text-brand-700">Seçilen Fotoğraf</div>
                <div class="text-2xl font-extrabold text-brand-900 mt-0.5">${selectedCodes.length} / ${c.quota}</div>
            </div>
            <div class="p-4 rounded-2xl bg-indigo-50 border border-indigo-100">
                <div class="text-[11px] font-semibold text-indigo-700">Albüm Kapağı</div>
                <div class="text-sm font-mono font-bold text-indigo-900 mt-1">${escapeHtml(c.coverCode || 'Henüz seçilmedi')}</div>
            </div>
            <div class="p-4 rounded-2xl bg-emerald-50 border border-emerald-100">
                <div class="text-[11px] font-semibold text-emerald-700">Kanvas Tablo</div>
                <div class="text-sm font-mono font-bold text-emerald-900 mt-1">${escapeHtml(c.canvasCode || 'Henüz seçilmedi')}</div>
            </div>
            ${c.poster && c.poster !== 'Yok' ? `<div class="p-4 rounded-2xl bg-orange-50 border border-orange-100">
                <div class="text-[11px] font-semibold text-orange-700">Poster</div>
                <div class="text-sm font-mono font-bold text-orange-900 mt-1">${escapeHtml(c.posterCode || 'Henüz seçilmedi')}</div>
            </div>` : ''}
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 class="text-sm font-bold text-slate-900">Seçtiğim Fotoğraflar (${selectedCodes.length})</h3>
            ${selectedPhotos.length ? `
                <div class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                    ${selectedPhotos.map(p => `
                        <div class="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                            <img src="${p.url}" alt="${escapeHtml(p.filename)}" loading="lazy" class="w-full aspect-[4/3] object-cover">
                            <div class="p-1.5 text-[10px] font-mono font-bold text-slate-700 truncate text-center">${escapeHtml(p.filename)}</div>
                        </div>
                    `).join('')}
                </div>
            ` : `<div class="text-xs text-slate-400 py-4 text-center">Henüz fotoğraf seçmediniz.</div>`}
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h3 class="text-sm font-bold text-slate-900">Bıraktığım Notlar (${notes.length})</h3>
            ${notes.length ? notes.map(n => `
                <div class="p-3 rounded-xl bg-amber-50/60 border border-amber-200 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 text-xs">
                    <span class="font-mono font-bold text-amber-900 shrink-0">${escapeHtml(n.code)}</span>
                    <span class="text-slate-700">${escapeHtml(n.text)}</span>
                </div>
            `).join('') : `<div class="text-xs text-slate-400 py-4 text-center">Henüz not bırakmadınız.</div>`}
        </div>
    `;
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
    renderClientClips(c);
    renderDownloadPicker(c);
    renderGuestCodes();
}

function getPhotoDownloadUrl(customerId, filename, stage = 'edited') {
    const tokenParam = AUTH_TOKEN ? `?token=${encodeURIComponent(AUTH_TOKEN)}` : '';
    return `${API_BASE}/api/customers/${customerId}/photos/${encodeURIComponent(filename)}/download${tokenParam}&stage=${encodeURIComponent(stage)}`;
}

async function downloadFileWithAuth(path, fallbackName) {
    try {
        showToast('Arşiv hazırlanıyor, lütfen bekleyin...', 'loader');
        const res = await apiFetch(path);
        if (!res.ok) {
            let detail = 'İndirme başarısız oldu.';
            try {
                const err = await res.json();
                if (err?.detail) detail = err.detail;
            } catch (_) {}
            return showToast(detail, 'alert-circle');
        }
        const disp = res.headers.get('Content-Disposition') || '';
        const match = disp.match(/filename="?([^";]+)"?/i);
        const filename = match ? match[1] : fallbackName;

        const totalBytes = Number(res.headers.get('Content-Length') || 0);
        let blob;

        if (res.body && typeof res.body.getReader === 'function') {
            const reader = res.body.getReader();
            const chunks = [];
            let received = 0;
            let lastToastAt = 0;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                chunks.push(value);
                received += value.length;

                const now = Date.now();
                if (now - lastToastAt > 900) {
                    lastToastAt = now;
                    const mb = (received / (1024 * 1024)).toFixed(1);
                    if (totalBytes > 0) {
                        const pct = Math.min(99, Math.round((received / totalBytes) * 100));
                        showToast(`${filename} indiriliyor... %${pct} (${mb} MB)`, 'download');
                    } else {
                        showToast(`${filename} indiriliyor... ${mb} MB`, 'download');
                    }
                }
            }
            blob = new Blob(chunks, { type: res.headers.get('Content-Type') || 'application/zip' });
        } else {
            blob = await res.blob();
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        showToast(`${filename} indirildi.`, 'check-circle');
    } catch (_) {
        showToast('Sunucuya bağlanılamadı.', 'alert-circle');
    }
}

async function downloadSingleOriginalPhoto(customerId, filename, stage = 'edited') {
    const c = getClient();
    if (!c) return;
    if (!c.downloadEnabled && !isGuestMode) {
        return showToast('İndirme şu anda kapalı.', 'lock');
    }
    const path = `/api/customers/${customerId}/photos/${encodeURIComponent(filename)}/download?stage=${encodeURIComponent(stage || 'edited')}`;
    await downloadFileWithAuth(path, filename);
}

function toggleBatchDownloadFile(filename, checked) {
    if (checked) batchDownloadSelection.add(filename);
    else batchDownloadSelection.delete(filename);
    const badge = document.getElementById('batchDownloadCount');
    if (badge) badge.textContent = `${batchDownloadSelection.size} fotoğraf seçildi`;
}

function toggleAllBatchDownloadFiles(selectAll) {
    batchDownloadSelection.clear();
    if (selectAll) {
        activeCustomerPhotos.forEach(p => batchDownloadSelection.add(p.filename));
    }
    const c = getClient();
    if (c) renderDownloadPicker(c);
}

async function triggerSelectedBatchZipDownload() {
    const c = getClient();
    if (!c) return;
    if (!c.downloadEnabled && !isGuestMode) {
        return showToast('İndirme şu anda kapalı.', 'lock');
    }
    if (!batchDownloadSelection.size) {
        return showToast('Önce indirmek istediğiniz fotoğrafları işaretleyin.', 'alert-circle');
    }
    const filesParam = encodeURIComponent(Array.from(batchDownloadSelection).join(','));
    await downloadFileWithAuth(
        `/api/customers/${c.id}/photos/download-zip?stage=edited&filenames=${filesParam}`,
        'secili_listem.zip'
    );
}

let pickerLimit = 40;
function renderDownloadPicker(c) {
    const clipsPanel = document.getElementById('ctab-clips');
    if (!clipsPanel || !c) return;
    let box = document.getElementById('clientBatchDownloadBox');
    if (!box) {
        box = document.createElement('div');
        box.id = 'clientBatchDownloadBox';
        box.className = 'bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5 shadow-sm';
        clipsPanel.appendChild(box);
    }

    if (!c.downloadEnabled) {
        box.innerHTML = `<div class="text-xs text-slate-500 text-center py-4">Fotoğraf indirme yetkisi şu anda kapalı.</div>`;
        return;
    }

    box.innerHTML = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
            <div>
                <h3 class="text-sm font-bold text-slate-900">Tekil &amp; Toplu Orijinal Fotoğraf İndirme</h3>
                <p class="text-[11px] text-slate-500">İstediğiniz fotoğrafı tek tek orijinal kalitede indirin veya işaretlediklerinizi ZIP olarak alın.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <span id="batchDownloadCount" class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">${batchDownloadSelection.size} fotoğraf seçildi</span>
                <button type="button" onclick="toggleAllBatchDownloadFiles(true)" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50">Tümünü İşaretle</button>
                <button type="button" onclick="toggleAllBatchDownloadFiles(false)" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-500 hover:bg-slate-50">Temizle</button>
                <button type="button" onclick="triggerSelectedBatchZipDownload()" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">İşaretlediklerimi ZIP İndir</button>
            </div>
        </div>
        <div class="flex flex-wrap gap-2">
            <button type="button" onclick="triggerZipDownload(true)" class="px-4 py-3 rounded-xl bg-white border border-brand-200 text-brand-700 text-xs font-bold">Seçilenleri ZIP İndir</button>
            <button type="button" onclick="triggerZipDownload(false)" class="px-4 py-3 rounded-xl bg-brand-600 text-white text-xs font-bold">Tümünü ZIP İndir</button>
            <button type="button" onclick="downloadAllPhotosAsJpg(false)" class="px-4 py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold">Tümünü JPG İndir</button>
            <button type="button" onclick="downloadAllPhotosAsJpg(true)" class="px-4 py-3 rounded-xl bg-white border border-emerald-300 text-emerald-700 text-xs font-bold">Seçilenleri JPG İndir</button>
        </div>
        ${activeCustomerPhotos.length ? `
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 max-h-[460px] overflow-y-auto pr-1">
                ${activeCustomerPhotos.slice(0, pickerLimit).map(p => {
                    const checked = batchDownloadSelection.has(p.filename);
                    return `
                    <div class="rounded-xl border ${checked ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'} overflow-hidden bg-slate-50 flex flex-col">
                        <label class="relative aspect-[4/3] block cursor-pointer bg-slate-100 overflow-hidden">
                            <img src="${p.url}" alt="${escapeHtml(p.filename)}" loading="lazy" class="w-full h-full object-cover">
                            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleBatchDownloadFile('${escapeHtml(p.filename)}', this.checked)" class="absolute top-2 left-2 w-4 h-4 rounded accent-emerald-600">
                        </label>
                        <div class="p-2 bg-white space-y-1.5">
                            <div class="text-[10px] font-mono font-bold text-slate-700 truncate">${escapeHtml(p.filename)}</div>
                            <button type="button" onclick="downloadSingleOriginalPhoto(${c.id}, '${escapeHtml(p.filename)}', '${escapeHtml(p.stage || 'edited')}')" class="block w-full text-center py-1 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 text-[10px] font-bold">Orijinal İndir</button>
                        </div>
                    </div>`;
                }).join('')}
            </div>
            ${activeCustomerPhotos.length > pickerLimit ? `<button type="button" onclick="pickerLimit += 40; renderDownloadPicker(getClient())" class="w-full py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700">Daha fazla göster</button>` : ''}
        ` : `<div class="text-xs text-slate-400 py-6 text-center">İndirilebilir fotoğraf bulunamadı.</div>`}
    `;
}

function renderClientClips(c) {
    const clipsPanel = document.getElementById('ctab-clips');
    if (!clipsPanel || !c) return;
    let wrap = document.getElementById('clientClipsGrid');
    if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'clientClipsGrid';
        wrap.className = 'grid grid-cols-1 md:grid-cols-2 gap-4';
        clipsPanel.appendChild(wrap);
    }
    const clips = Array.isArray(c.clipsList) ? c.clipsList : [];
    const tokenParam = AUTH_TOKEN ? `token=${encodeURIComponent(AUTH_TOKEN)}` : '';
    wrap.innerHTML = clips.length ? clips.map(cl => {
        const baseUrl = `${API_BASE}/api/customers/${c.id}/clips/${encodeURIComponent(cl.filename)}/stream`;
        const streamUrl = `${baseUrl}?${tokenParam}`;
        const dlUrl = `${baseUrl}?download=1&${tokenParam}`;
        const mb = cl.size_bytes ? `${(cl.size_bytes / (1024 * 1024)).toFixed(1)} MB` : '';
        return `
        <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm space-y-2.5 p-3.5">
            <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                    <div class="text-xs font-bold text-slate-900 truncate">${escapeHtml(cl.title || cl.filename)}</div>
                    <div class="text-[10px] font-mono text-slate-400 truncate">${escapeHtml(cl.filename)}${mb ? ` • ${mb}` : ''}</div>
                </div>
                ${c.downloadEnabled ? `<a href="${dlUrl}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shrink-0">İndir</a>` : ''}
            </div>
            <video controls playsinline preload="metadata" class="w-full rounded-xl bg-slate-950 aspect-video" src="${streamUrl}"></video>
        </div>`;
    }).join('') : `<div class="col-span-full p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-400">Henüz klip yüklenmedi.</div>`;
}

let galleryLimit = 40;
const moreObserver = new IntersectionObserver(es => {
    if (es.some(e => e.isIntersecting)) { galleryLimit += 40; renderClientGallery(); }
}, { rootMargin: '600px' });

function paintGrid(cards, total) {
    const grid = document.getElementById('clientPhotosGrid');
    moreObserver.disconnect();
    if (!cards.length) { grid.innerHTML = '<div class="col-span-full py-12 text-center text-xs text-slate-400">Bu filtrede fotoğraf bulunamadı.</div>'; return; }
    const old = new Map([...grid.children].map(n => [n._html, n]));
    const nodes = cards.map(html => {
        if (old.has(html)) return old.get(html);
        const t = document.createElement('template'); t.innerHTML = html.trim();
        const n = t.content.firstChild; n._html = html; return n;
    });
    nodes.forEach((n, i) => { if (grid.children[i] !== n) grid.insertBefore(n, grid.children[i] || null); });
    while (grid.children.length > nodes.length) grid.lastElementChild.remove();
    if (total > cards.length) {
        const more = document.createElement('div');
        more.className = 'col-span-full py-4 text-center text-xs text-slate-400';
        more.textContent = `${cards.length} / ${total} gösteriliyor…`;
        grid.appendChild(more);
        moreObserver.observe(more);
    }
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

    const isLocked = isClientSelectionLocked(c);
    const canEdit = !isLocked && !isGuestMode;
    const completeBtn = document.getElementById('completeSelectionBtn');
    if (completeBtn) {
        completeBtn.disabled = Boolean(isGuestMode || isLocked);
        completeBtn.className = (isGuestMode || isLocked)
            ? 'px-4 py-2.5 rounded-xl bg-slate-300 text-slate-600 font-bold text-xs sm:text-sm cursor-not-allowed'
            : 'px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs sm:text-sm';
        completeBtn.textContent = isLocked ? 'Seçim Kilitlendi' : 'Seçimi Tamamla';
        completeBtn._orig = completeBtn._orig || completeBtn.onclick;
        completeBtn.onclick = completeBtn._orig;
        if (isLocked && !isGuestMode && c.selectionEnabled) {
            completeBtn.disabled = false;
            completeBtn.textContent = '🔓 Seçim İzni İste';
            completeBtn.className = 'px-4 py-2.5 rounded-xl bg-amber-500 text-white font-bold text-xs sm:text-sm';
            completeBtn.onclick = requestUnlock;
        }
    }
    const visible = activeCustomerPhotos.map((p, idx) => ({ p, idx })).filter(({ p }) => {
        if (clientPhotoFilter === 'selected') return (c.selected || []).includes(p.code);
        if (clientPhotoFilter === 'noted') return (c.notes || []).some(n => n.code === p.code);
        return true;
    });

    const cards = visible.slice(0, galleryLimit).map(({ p, idx }) => {
        const isSel = (c.selected || []).includes(p.code);
        const noteObj = (c.notes || []).find(n => n.code === p.code);
        const isCover = c.coverCode === p.code;
        const isCanvas = c.canvasCode === p.code;
        const isPoster = c.posterCode === p.code;
        return `<div class="group bg-white rounded-2xl overflow-hidden border ${isSel ? 'border-brand-600 ring-2 ring-brand-600/25' : 'border-slate-200'} shadow-sm relative">
            <div onclick="openLightbox(${idx})" class="relative aspect-[4/3] bg-slate-100 cursor-zoom-in overflow-hidden">
                <img src="${p.url}" alt="${escapeHtml(p.filename)}" loading="lazy" decoding="async" class="w-full h-full object-cover">
                <div class="absolute top-1.5 left-1.5 flex flex-wrap gap-1">
                    ${isCover ? '<span class="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[9px] font-bold">Kapak</span>' : ''}
                    ${isCanvas ? '<span class="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold">Kanvas</span>' : ''}
                    ${isPoster ? '<span class="px-1.5 py-0.5 rounded-full bg-orange-600 text-white text-[9px] font-bold">Poster</span>' : ''}
                </div>
            </div>
            ${canEdit ? `
            <button type="button" aria-label="Seç" onclick="event.stopPropagation(); activeNotePhotoCode='${escapeHtml(p.code)}'; toggleClientPhoto('${escapeHtml(p.code)}')" class="absolute top-2 right-2 w-6 h-6 rounded-full border-2 flex items-center justify-center transition shadow ${isSel ? 'bg-brand-600 border-white text-white' : 'bg-slate-950/35 border-white text-transparent hover:bg-slate-950/55'}">
                <span class="text-[11px] font-extrabold leading-none">✓</span>
            </button>` : ''}
            <div class="p-1.5 sm:p-2 space-y-1">
                <div class="flex items-center justify-between gap-1">
                    <button type="button" onclick="activeNotePhotoCode='${escapeHtml(p.code)}'; document.getElementById('quickNoteInput').placeholder='${escapeHtml(p.filename)} için not yazın...'; document.getElementById('quickNoteInput').focus();" class="font-mono text-[10px] font-bold text-slate-700 truncate text-left hover:text-brand-600">${escapeHtml(p.filename)}</button>
                </div>
                ${canEdit ? `<div class="pick-row">
                    <button type="button" class="${isSel ? 'on' : ''}" onclick="toggleClientPhoto('${escapeHtml(p.code)}')">${isSel ? '✓ Seçildi' : 'Seç'}</button>
                    <button type="button" class="${isCover ? 'on' : ''}" onclick="toggleCoverOrCanvas('${escapeHtml(p.code)}','cover')">Kapak</button>
                    ${c.canvas && c.canvas !== 'Yok' ? `<button type="button" class="${isCanvas ? 'on' : ''}" onclick="toggleCoverOrCanvas('${escapeHtml(p.code)}','canvas')">Kanvas</button>` : ''}
                    ${c.poster && c.poster !== 'Yok' ? `<button type="button" class="${isPoster ? 'on' : ''}" onclick="toggleCoverOrCanvas('${escapeHtml(p.code)}','poster')">Poster</button>` : ''}
                </div>` : ''}
                ${noteObj ? `<div class="text-[9px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded px-1.5 py-0.5 truncate" title="${escapeHtml(noteObj.text)}">${escapeHtml(noteObj.text)}</div>` : ''}
            </div>
        </div>`;
    });
    paintGrid(cards, visible.length);
    syncClientStageVisibility();
}

async function submitQuickPhotoNote() {
    const c = getClient();
    if (!c || isGuestMode || isClientSelectionLocked(c)) return;
    const inp = document.getElementById('quickNoteInput');
    const text = (inp?.value || '').trim();
    if (!text) return showToast('Lütfen bir not yazın.', 'alert-circle');
    const targetCode = activeNotePhotoCode || (c.selected && c.selected[c.selected.length - 1]) || activeCustomerPhotos[0]?.code;
    if (!targetCode) return showToast('Not eklenecek fotoğraf bulunamadı.', 'alert-circle');
    c.notes = (c.notes || []).filter(n => n.code !== targetCode);
    c.notes.push({ code: targetCode, text });
    inp.value = '';
    await saveSelectionToBackend(false);
    renderClientGallery();
    showToast(`${targetCode} için not kaydedildi.`, 'check-circle');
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
            poster_code: c.posterCode || '',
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

function updateLightboxSelectButton() {
    const p = activeCustomerPhotos[lightboxIndex];
    const c = getClient();
    const btn = document.getElementById('lbSelectBtn');
    if (!p || !c || !btn) return;
    const isSel = (c.selected || []).includes(p.code);
    const canEdit = !isClientSelectionLocked(c) && !isGuestMode;
    btn.disabled = !canEdit;
    btn.textContent = isSel ? 'Seçildi' : 'Seç';
    btn.className = isSel
        ? 'px-4 py-2 rounded-xl text-xs font-bold bg-brand-600 text-white border border-brand-500 shadow-sm transition shrink-0'
        : 'px-4 py-2 rounded-xl text-xs font-bold bg-white/15 text-white border border-white/25 hover:bg-white/25 transition shrink-0';
}

async function toggleClientPhoto(code) {
    const c = getClient();
    if (!c || isClientSelectionLocked(c) || isGuestMode) return showToast('Seçim kilitlendiği için değişiklik yapılamaz.', 'lock');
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
    updateLightboxSelectButton();
    await saveSelectionToBackend(false);
}

async function toggleCoverOrCanvas(code, kind) {
    const c = getClient();
    if (!c || isClientSelectionLocked(c) || isGuestMode) return showToast('Seçim kilitlendiği için değişiklik yapılamaz.', 'lock');
    if (kind === 'cover') {
        c.coverCode = c.coverCode === code ? '' : code;
        showToast(c.coverCode ? `${code} albüm kapağı seçildi.` : 'Albüm kapağı kaldırıldı.', 'check-circle');
    } else if (kind === 'poster') {
        c.posterCode = c.posterCode === code ? '' : code;
        showToast(c.posterCode ? `${code} poster seçildi.` : 'Poster seçimi kaldırıldı.', 'check-circle');
    } else {
        c.canvasCode = c.canvasCode === code ? '' : code;
        showToast(c.canvasCode ? `${code} kanvas tablo seçildi.` : 'Kanvas seçimi kaldırıldı.', 'check-circle');
    }
    renderClientGallery();
    await saveSelectionToBackend(false);
}

async function completeClientSelection() {
    const c = getClient();
    if (!c || isGuestMode || isClientSelectionLocked(c)) return;
    await saveSelectionToBackend(true);
    c.status = 'Seçim tamamlandı';
    c.lockTimerEnd = Date.now() + 15 * 60 * 1000;
    clientStage = 'submitted';
    renderClientGallery();
    updateLightboxSelectButton();
    syncClientStageVisibility();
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
        c.status = 'Tasarım onaylandı';
        renderClientExtraTabs();
        showToast('Albüm tasarımı onaylandı! Stüdyoya bildirim gönderildi.', 'check-circle');
    } else {
        showToast('Tasarım onaylanamadı.', 'alert-circle');
    }
}

function startNativeDownload(path) {
    const a = document.createElement('a');
    a.href = `${API_BASE}${path}&token=${encodeURIComponent(AUTH_TOKEN)}`;
    document.body.appendChild(a); a.click(); a.remove();
    showToast('ZIP hazırlanıyor, indirme birazdan başlayacak.', 'download');
}

async function triggerZipDownload(onlySelected) {
    const c = getClient();
    if (!c) return;
    if (!c.downloadEnabled && !isGuestMode) {
        return showToast('İndirme şu anda kapalı.', 'lock');
    }
    const fallback = onlySelected ? 'secilenler.zip' : 'tum_fotograflar.zip';
    startNativeDownload(`/api/customers/${c.id}/photos/download-zip?stage=edited&only_selected=${onlySelected}`);
}

let isBatchJpgDownloading = false;
async function downloadAllPhotosAsJpg(onlySelected = false) {
    const c = getClient();
    if (!c) return;
    if (!c.downloadEnabled && !isGuestMode) {
        return showToast('İndirme şu anda kapalı.', 'lock');
    }
    const list = onlySelected ? activeCustomerPhotos.filter(p => (c.selected || []).includes(p.code)) : activeCustomerPhotos;
    if (!list.length) {
        return showToast('İndirilecek fotoğraf bulunamadı.', 'alert-circle');
    }
    if (isBatchJpgDownloading) {
        return showToast('JPG indirme zaten devam ediyor...', 'loader');
    }
    isBatchJpgDownloading = true;
    try {
        const total = list.length;
        showToast(`${total} adet JPG indiriliyor, lütfen sekmeyi kapatmayın...`, 'download');
        for (let i = 0; i < total; i++) {
            const p = list[i];
            const path = `/api/customers/${c.id}/photos/${encodeURIComponent(p.filename)}/download?stage=${encodeURIComponent(p.stage || 'raw')}`;
            const res = await apiFetch(path);
            if (!res.ok) continue;
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = p.filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            showToast(`JPG indiriliyor: ${i + 1} / ${total}`, 'download');
            await new Promise(r => setTimeout(r, 350));
        }
        showToast(`Toplam ${total} JPG indirme tamamlandı.`, 'check-circle');
    } catch (_) {
        showToast('JPG indirme sırasında bağlantı kesildi.', 'alert-circle');
    } finally {
        isBatchJpgDownloading = false;
    }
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

function renderGuestCodes() {
    const c = getClient();
    const wrap = document.getElementById('guestCodesList');
    if (!c || !wrap) return;
    const codes = Array.isArray(c.guestCodes) ? c.guestCodes : [];
    if (!codes.length) {
        wrap.innerHTML = `<div class="text-xs text-slate-400 py-3">Henüz oluşturulmuş misafir davet kodu yok.</div>`;
        return;
    }
    wrap.innerHTML = codes.map(code => `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <span class="font-mono text-xs font-bold text-slate-800">${escapeHtml(code)}</span>
            <div class="flex items-center gap-1.5">
                <button type="button" onclick="copyText('${escapeHtml(code)}', 'Misafir kodu kopyalandı.')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100">Kopyala</button>
                ${!isGuestMode ? `<button type="button" onclick="revokeGuestCode('${escapeHtml(code)}')" class="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-600 hover:bg-rose-100">İptal Et</button>` : ''}
            </div>
        </div>
    `).join('');
}

async function revokeGuestCode(code) {
    const c = getClient();
    if (!c || isGuestMode) return;
    const res = await apiFetch(`/api/customers/${c.id}/guest-codes/${encodeURIComponent(code)}`, { method: 'DELETE' });
    if (!res.ok) return showToast('Kod iptal edilemedi.', 'alert-circle');
    c.guestCodes = (c.guestCodes || []).filter(x => x !== code);
    renderGuestCodes();
    showToast('Misafir kodu iptal edildi.', 'check-circle');
}

function openLightbox(idx) {
    const c = getClient(), p = activeCustomerPhotos[idx];
    if (!c || !p) return;
    lightboxIndex = idx;
    const imgEl = document.getElementById('lbImage');
    const hqUrl = buildHqUrl(p.url);
    const isAlreadyHq = loadedHqUrls.has(hqUrl);
    imgEl.dataset.current = hqUrl;
    imgEl.src = isAlreadyHq ? hqUrl : p.url;
    if (!isAlreadyHq && AUTH_TOKEN) {
        const hqImg = new Image();
        hqImg.onload = () => {
            loadedHqUrls.add(hqUrl);
            if (imgEl.dataset.current === hqUrl) imgEl.src = hqUrl;
            drainHqPrefetchQueue();
        };
        hqImg.onerror = () => drainHqPrefetchQueue();
        hqImg.src = hqUrl;
    } else if (isAlreadyHq) {
        loadedHqUrls.add(hqUrl);
        imgEl.dataset.hqLoaded = hqUrl;
    }

    if (activeCustomerPhotos.length > 1 && AUTH_TOKEN) {
        const prevPhoto = activeCustomerPhotos[(idx - 1 + activeCustomerPhotos.length) % activeCustomerPhotos.length];
        const nextPhoto = activeCustomerPhotos[(idx + 1) % activeCustomerPhotos.length];
        if (prevPhoto?.url) enqueueHqPrefetch(buildHqUrl(prevPhoto.url), true);
        if (nextPhoto?.url) enqueueHqPrefetch(buildHqUrl(nextPhoto.url), true);
    }

    document.getElementById('lbPhotoCode').textContent = p.filename;
    document.getElementById('lbCounter').textContent = `${idx + 1} / ${activeCustomerPhotos.length}`;
    const noteObj = (c.notes || []).find(n => n.code === p.code);
    document.getElementById('lbNoteInput').value = noteObj ? noteObj.text : '';
    syncNoteButton();
    updateLightboxSelectButton();

    const controls = document.getElementById('lbControlsWrap');
    if (controls && c.downloadEnabled) {
        let dlBtn = document.getElementById('lbOriginalDownloadLink');
        if (!dlBtn) {
            dlBtn = document.createElement('button');
            dlBtn.type = 'button';
            dlBtn.id = 'lbOriginalDownloadLink';
            dlBtn.className = 'px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0';
            dlBtn.textContent = 'Orijinal İndir';
            controls.appendChild(dlBtn);
        }
        dlBtn.onclick = () => downloadSingleOriginalPhoto(c.id, p.filename, p.stage || 'edited');
    }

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
function savedNote() {
    const p = activeCustomerPhotos[lightboxIndex], c = getClient();
    return (c?.notes || []).find(n => n.code === p?.code)?.text || '';
}
// Yazı kayıtlı notla aynıysa buton "Notu Sil" olur
function syncNoteButton() {
    const b = document.getElementById('lbNoteBtn'), saved = savedNote();
    const del = Boolean(saved) && document.getElementById('lbNoteInput').value.trim() === saved;
    b.textContent = del ? 'Notu Sil' : 'Not Kaydet';
    b.style.background = del ? '#dc2626' : '';
}
async function saveLightboxNote() {
    const p = activeCustomerPhotos[lightboxIndex];
    const c = getClient();
    if (!p || !c || isGuestMode) return;
    if (isClientSelectionLocked(c)) return showToast('Seçim kilitli, not değiştirilemez.', 'alert-circle');
    const input = document.getElementById('lbNoteInput');
    let text = input.value.trim();
    if (text && text === savedNote()) text = input.value = '';
    c.notes = (c.notes || []).filter(n => n.code !== p.code);
    if (text) c.notes.push({ code: p.code, text });
    await saveSelectionToBackend(false);
    renderClientGallery();
    syncNoteButton();
    showToast(text ? 'Not kaydedildi.' : 'Not silindi.', 'check-circle');
}
// ---- Özet hikâyesi (slayt) ----
let storySlides = [], storyIndex = 0, storyTimer = null, storyAudio = null, storySynth = null;
const STORY_MS = 5000;
const sharpUrl = p => `${p.url}&hq=${window.innerWidth <= 640 ? 3 : 2}`;

const STORY_WORDS = [
    ['Bir varmış', 'bir de hep olacakmış'], ['O bakış', 'bin kelimeye bedel'], ['Kalbin fotoğrafı', 'tam da böyle çekilir'],
    ['Gülüşünüz', 'günün en güzel ışığıydı'], ['El ele', 'her yol güzel'], ['Bu an', 'bir daha yaşanmaz, hep hatırlanır'],
    ['Aşk', 'ayrıntılarda saklı'], ['Yıllar sonra', 'bu kareye bakıp yine gülümseyeceksiniz'], ['İki insan', 'tek hikâye'],
    ['Zaman akar', 'bu kare kalır'], ['Mutluluk', 'size çok yakışmış'], ['Sessizce', 'birbirinize anlattıklarınız'],
    ['Bugünün heyecanı', 'yarının en güzel anısı'], ['Yan yana', 'en güzel poz bu'], ['Evet dediğiniz', 'her gün kutlu olsun']
];

function buildStorySlides() {
    const c = getClient();
    const pool = [...activeCustomerPhotos];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const picks = pool.slice(0, 16);
    const words = [...STORY_WORDS].sort(() => Math.random() - 0.5);
    const at = i => sharpUrl(picks[i % picks.length]);
    return [
        { img: at(0), top: 'Lens Fotoğrafçılık sunar', big: c.name, sub: 'Sizin hikâyeniz başlıyor' },
        ...picks.slice(1).map((p, i) => ({ img: sharpUrl(p), top: words[i % words.length][0], big: '', sub: words[i % words.length][1] })),
        { img: at(0), top: 'Bir ömür boyu', big: 'Mutluluklar 🤍', sub: 'Hikâyenizin parçası olmak çok güzeldi' },
        { outro: true }
    ];
}

// Önce assets/muzik klasöründeki şarkılar denenir; yoksa tarayıcının ürettiği melodi çalar
function startStoryMusic() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = Ctx ? new Ctx() : null;
    const files = [1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
    const audio = new Audio();
    storyAudio = audio;
    const next = () => {
        if (storyAudio !== audio) return;
        if (!files.length) return startSynth(ctx);
        audio.src = `./assets/muzik/${files.shift()}.mp3`;
        audio.play().catch(() => {});
    };
    audio.loop = true;
    audio.onerror = next;
    audio.onplaying = () => ctx?.close();
    storySynth = { ctx, timer: null };
    next();
}

function startSynth(ctx) {
    if (!ctx || ctx.state === 'closed' || !storySynth) return;
    const chords = [[261.6, 329.6, 392, 523.3], [220, 261.6, 329.6, 440], [174.6, 220, 261.6, 349.2], [196, 246.9, 293.7, 392]];
    let n = 0;
    const note = () => {
        const chord = chords[Math.floor(n / 8) % 4];
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
        o.type = 'triangle';
        o.frequency.value = chord[[0, 1, 2, 3, 2, 1, 2, 3][n % 8]];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + 1.7);
        n++;
    };
    note();
    storySynth.timer = setInterval(note, 420);
}

function stopStoryMusic() {
    if (storyAudio) { storyAudio.pause(); storyAudio = null; }
    if (storySynth) {
        clearInterval(storySynth.timer);
        if (storySynth.ctx && storySynth.ctx.state !== 'closed') storySynth.ctx.close();
        storySynth = null;
    }
}

function openStory() {
    if (!getClient() || !activeCustomerPhotos.length) return showToast('Fotoğraflar henüz yüklenmedi.', 'alert-circle');
    closeStory();
    storySlides = buildStorySlides();
    const el = document.createElement('div');
    el.id = 'storyOverlay';
    el.onclick = e => {
        if (e.target.closest('.story-close')) return closeStory();
        showStory(storyIndex + (e.clientX < window.innerWidth / 3 ? -1 : 1));
    };
    document.body.appendChild(el);
    startStoryMusic();
    showStory(0);
}

function showStory(i) {
    const el = document.getElementById('storyOverlay');
    if (!el) return;
    clearTimeout(storyTimer);
    if (i >= storySlides.length) return closeStory();
    storyIndex = Math.max(0, i);
    const s = storySlides[storyIndex];
    el.innerHTML = `<div class="story-card">
        ${s.img ? `<img class="story-bg" src="${s.img}" alt="">` : ''}
        <div class="story-bars">${storySlides.map((_, n) => `<i class="${n < storyIndex ? 'done' : n === storyIndex ? 'live' : ''}"></i>`).join('')}</div>
        <button type="button" class="story-close" aria-label="Kapat">✕</button>
        ${s.outro ? '<div class="story-outro"><div>◎</div><b>LENS</b><span>FOTOĞRAFÇILIK</span><p>Anılarınız bizde güzel</p></div>'
            : `<div class="story-mark">LENS FOTOĞRAFÇILIK</div>
        <div class="story-text"><small>${escapeHtml(s.top)}</small>${s.big ? `<b>${escapeHtml(s.big)}</b>` : ''}<p>${escapeHtml(s.sub)}</p></div>`}
    </div>`;
    const nextImg = storySlides[storyIndex + 1]?.img;
    if (nextImg) new Image().src = nextImg;
    storyTimer = setTimeout(() => showStory(storyIndex + 1), STORY_MS);
}

function closeStory() {
    clearTimeout(storyTimer);
    stopStoryMusic();
    document.getElementById('storyOverlay')?.remove();
}

async function requestUnlock() {
    const c = getClient();
    if (!c || isGuestMode) return;
    const res = await apiFetch(`/api/customers/${c.id}/unlock-request`, { method: 'POST' });
    if (!res.ok) return showToast('İstek gönderilemedi.', 'alert-circle');
    showToast('İsteğiniz stüdyoya iletildi. Onaylanınca seçim açılacak.', 'check-circle');
}

// Kilitliyken onay geldi mi diye 20 saniyede bir bak
setInterval(async () => {
    const c = getClient();
    if (AUTH_ROLE !== 'customer' || !c || !isClientSelectionLocked(c) || document.hidden) return;
    await loadStateFromBackend();
    const fresh = getClient();
    if (fresh && !isClientSelectionLocked(fresh)) {
        renderClientGallery();
        updateLightboxSelectButton();
        showToast('Seçim hakkınız açıldı 🎉', 'check-circle');
    }
}, 20000);
