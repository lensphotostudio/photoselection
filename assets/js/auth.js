function openSecretVault() {
    document.getElementById('loginServerUrlInput').value = '';
    document.getElementById('loginServerActiveHint').textContent = '';
    document.getElementById('secretVaultModal').classList.remove('hidden');
}
function closeSecretVault() { document.getElementById('secretVaultModal').classList.add('hidden'); }

window.addEventListener('keydown', (e) => {
    const isL = e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l';
    const isK = e.ctrlKey && e.altKey && e.key.toLowerCase() === 'k';
    if (isL || isK) {
        e.preventDefault();
        openSecretVault();
    }
});

// Console üzerinden doğrudan açmak için yardımcı: window.__openLensVault()
window.__openLensVault = openSecretVault;

function saveLoginServerUrl() {
    const raw = (document.getElementById('loginServerUrlInput')?.value || '').trim().replace(/\/+$/, '');
    if (!raw || !/^https?:\/\//i.test(raw)) return showToast('Geçerli bir http/https adresi girin.', 'alert-circle');
    FUNNEL_URL = raw;
    localStorage.setItem('lens_funnel_url', raw);
    API_BASE = IS_LOCAL_PREVIEW ? 'http://127.0.0.1:8000' : raw;
    const hint = document.getElementById('loginServerActiveHint');
    if (hint) hint.textContent = `Aktif API: ${API_BASE}`;
    showToast('Tünel adresi kaydedildi, test ediliyor...', 'check-circle');
    checkBackendMaintenance(true);
}

function resetLoginServerUrl() {
    localStorage.removeItem('lens_funnel_url');
    FUNNEL_URL = DEFAULT_TUNNEL_URL;
    API_BASE = IS_LOCAL_PREVIEW ? 'http://127.0.0.1:8000' : FUNNEL_URL;
    const urlInp = document.getElementById('loginServerUrlInput');
    if (urlInp) urlInp.value = FUNNEL_URL;
    const hint = document.getElementById('loginServerActiveHint');
    if (hint) hint.textContent = `Aktif API: ${API_BASE}`;
    showToast('Varsayılan sunucu adresine dönüldü.', 'rotate-ccw');
    checkBackendMaintenance(true);
}

function applyMaintenanceUI(isMaintenance, message = '') {
    isBackendMaintenance = isMaintenance;
    const mScreen = document.getElementById('maintenanceScreen');
    const loginScreen = document.getElementById('loginScreen');
    const adminApp = document.getElementById('adminApp');
    const clientApp = document.getElementById('clientApp');
    if (isMaintenance) {
        const txt = document.getElementById('maintenanceScreenText');
        const tm = document.getElementById('maintenanceScreenTime');
        if (txt) txt.textContent = message || 'Stüdyo sunucusu şu anda bakımda. Lütfen daha sonra tekrar deneyin.';
        if (tm) tm.textContent = 'Son kontrol: ' + new Date().toLocaleTimeString('tr-TR');
        mScreen?.classList.remove('hidden');
        loginScreen?.classList.add('hidden');
        adminApp?.classList.add('hidden');
        clientApp?.classList.add('hidden');
    } else {
        mScreen?.classList.add('hidden');
        const hasActiveSession = Boolean(AUTH_TOKEN && (AUTH_ROLE === 'admin' || AUTH_ROLE === 'staff' || currentCustomerId));
        if (!hasActiveSession) {
            loginScreen?.classList.remove('hidden');
            adminApp?.classList.add('hidden');
            clientApp?.classList.add('hidden');
        }
    }
    if (window.lucide) lucide.createIcons();
}

async function checkBackendMaintenance(manual = false) {
    try {
        const res = await fetch(`${API_BASE}/api/status`, { method: 'GET', cache: 'no-store' });
        if (!res.ok) {
            applyMaintenanceUI(true, 'Sunucu şu anda geçici olarak yanıt veremiyor (Bakımda).');
            return true;
        }
        const data = await res.json();
        if (data.maintenance) {
            applyMaintenanceUI(true, 'Sistem yönetici tarafından bakıma alındı.');
            return true;
        }
        applyMaintenanceUI(false);
        if (manual) showToast('Sunucu aktif ve çevrimiçi.', 'check-circle');
        return false;
    } catch (_) {
        applyMaintenanceUI(true, 'Sunucuya ulaşılamıyor. Stüdyo bilgisayarı kapalı veya bakımda olabilir.');
        return true;
    }
}

function switchLoginTab(mode) {
    currentLoginMode = mode;
    document.getElementById('loginError')?.classList.add('hidden');
    const isAdmin = mode === 'admin';
    const isGuest = mode === 'guest';
    document.getElementById('loginTabsWrap')?.classList.toggle('hidden', isAdmin);
    document.getElementById('adminBackToClientWrap')?.classList.toggle('hidden', !isAdmin);

    const tabClient = document.getElementById('tabClientLogin');
    if (tabClient) tabClient.className = mode === 'client' ? 'py-2 rounded-lg text-xs font-bold transition bg-white text-brand-600 shadow-sm' : 'py-2 rounded-lg text-xs font-semibold transition text-slate-500 hover:text-slate-700';
    const tabGuest = document.getElementById('tabGuestLogin');
    if (tabGuest) tabGuest.className = isGuest ? 'py-2 rounded-lg text-xs font-bold transition bg-white text-brand-600 shadow-sm' : 'py-2 rounded-lg text-xs font-semibold transition text-slate-500 hover:text-slate-700';

    const titleEl = document.getElementById('loginTitle');
    if (titleEl) titleEl.textContent = isAdmin ? 'Yönetici Girişi' : (isGuest ? 'Misafir Galerisi' : 'Müşteri Girişi');
    const subEl = document.getElementById('loginSubtitle');
    if (subEl) subEl.textContent = isAdmin ? 'SQLite & HDD Yönetim Paneli' : (isGuest ? 'Sadece görüntüleme ve indirme izni' : 'Fotoğraflarınızı seçin ve indirin');
    const uLbl = document.getElementById('loginUsernameLabel');
    if (uLbl) uLbl.textContent = isAdmin ? 'Yönetici Kullanıcı Adı' : 'Galeri Hesabı';
    const pLbl = document.getElementById('loginPasswordLabel');
    if (pLbl) pLbl.textContent = isAdmin ? 'Şifre' : 'PIN Kodu';

    document.getElementById('usernameFieldWrap')?.classList.toggle('hidden', isGuest);
    document.getElementById('guestCodeFieldWrap')?.classList.toggle('hidden', !isGuest);
    document.getElementById('passwordFieldWrap')?.classList.toggle('hidden', isGuest);
    document.getElementById('rememberMeWrap')?.classList.toggle('hidden', isGuest);

    const uInp = document.getElementById('loginUsername');
    const pInp = document.getElementById('loginPassword');
    const gInp = document.getElementById('loginGuestCode');
    if (uInp) uInp.required = !isGuest;
    if (pInp) pInp.required = !isGuest;
    if (gInp) gInp.required = isGuest;

    const btn = document.getElementById('loginSubmitBtn');
    if (btn) btn.textContent = isGuest ? 'MİSAFİR OLARAK GİR' : 'GÜVENLİ GİRİŞ';

    // Linkten gelen kullanıcı adı varsa müşteri sekmesinde kilitli tut
    const inviteUser = (uInp?.dataset?.inviteUser || '').trim();
    if (uInp && mode === 'client' && inviteUser) {
        uInp.value = inviteUser;
        uInp.readOnly = true;
        uInp.classList.add('bg-slate-100', 'text-slate-600', 'cursor-not-allowed');
        if (subEl) subEl.textContent = `${inviteUser} galerisi — yalnızca PIN kodunuzu girin`;
    } else if (uInp && mode !== 'client') {
        uInp.readOnly = false;
        uInp.classList.remove('bg-slate-100', 'text-slate-600', 'cursor-not-allowed');
    }
    if (window.lucide) lucide.createIcons();
}

function showLoginError(msg) {
    const errText = document.getElementById('loginErrorText');
    if (errText) errText.textContent = msg;
    document.getElementById('loginError')?.classList.remove('hidden');
}

function mapCustomerRow(r) {
    return {
        id: r.id,
        pin: r.pin_plain || '',
        features: r.features || {},
        name: r.name,
        username: r.username,
        phone: r.phone || '',
        type: r.event_type || 'Düğün',
        date: r.event_date || '',
        time: r.event_time || '18:00 - 23:00',
        venue: r.venue || '',
        drone: Boolean(r.has_drone),
        jib: Boolean(r.has_jib),
        packageName: r.package_name || 'Özel Paket',
        album: r.album_size || 'Albüm Yok',
        familyAlbum: Boolean(r.family_album),
        poster: r.poster || 'Yok',
        canvas: r.canvas || 'Yok',
        clips: r.clips || 'Yok',
        quota: Number(r.quota || 0),
        selectionEnabled: Boolean(r.selection_enabled),
        downloadEnabled: Boolean(r.download_enabled),
        loggedIn: Boolean(r.logged_in),
        locked: Boolean(r.locked),
        lockTimerEnd: r.lock_timer_end || null,
        selectedCount: r.selected_count || 0,
        lastSeen: r.last_seen || '',
        pushOn: Boolean(r.push_on),
        stageAt: r.stage_updated_at || '',
        status: r.status || 'Rezervasyon alındı',
        price: Number(r.price || 0),
        paid: Number(r.paid || 0),
        coverCode: r.cover_code || '',
        canvasCode: r.canvas_code || '',
        posterCode: r.poster_code || '',
        preparing: Boolean(r.preparing),
        heroPhoto: r.hero_photo || '',
        hddPath: r.hdd_path || '',
        designFolderPath: r.design_folder_path || '',
        clipsFolderPath: r.clips_folder_path || '',
        designApproved: Boolean(r.design_approved),
        notes: Array.isArray(r.notes_json) ? r.notes_json : [],
        designPages: Array.isArray(r.design_pages_json) ? r.design_pages_json : [],
        clipsList: Array.isArray(r.clips_json) ? r.clips_json : [],
        guestCodes: (r.guest_invites || []).filter(g => !g.is_revoked).map(g => g.code),
        selected: r.selected_codes || [],
        hasAlbum: r.has_album !== false
    };
}

async function loadStateFromBackend() {
    if (!AUTH_TOKEN) return;
    if (AUTH_ROLE === 'admin' || AUTH_ROLE === 'staff') {
        const [pkgRes, custRes, expRes, notifRes] = await Promise.all([
            apiFetch('/api/packages'),
            apiFetch('/api/customers'),
            apiFetch('/api/expenses'),
            apiFetch('/api/notifications')
        ]);
        if (pkgRes.ok) {
            const pRows = await pkgRes.json();
            packages.length = 0;
            pRows.forEach(p => packages.push({ features: p.features, id: p.id, name: p.name, desc: p.description, quota: Number(p.quota || 0), selectionEnabled: Boolean(p.selection_enabled), defaultPrice: Number(p.default_price || 0) }));
        }
        if (custRes.ok) {
            const cRows = await custRes.json();
            customers.length = 0;
            cRows.forEach(r => customers.push(mapCustomerRow(r)));
        }
        if (expRes.ok) {
            const eRows = await expRes.json();
            expenses.length = 0;
            eRows.forEach(x => expenses.push({ id: x.id, date: x.expense_date, title: x.title, cat: x.category, amount: Number(x.amount || 0) }));
        }
        if (notifRes.ok) {
            const nRows = await notifRes.json();
            notifications.length = 0;
            nRows.forEach(n => notifications.push({ action: n.action_type, id: n.id, level: n.level, title: n.title, customer: n.customer_name, phone: n.phone, desc: n.description, sent: Boolean(n.sent), whatsappDraft: n.whatsapp_draft }));
        }
    } else if (currentCustomerId) {
        const galRes = await apiFetch(`/api/customers/${currentCustomerId}/gallery`);
        if (galRes.ok) {
            const g = await galRes.json();
            const c = mapCustomerRow({ ...g.customer, guest_invites: g.guest_invites });

            // Aynı dosya adı hem raw hem edited olarak gelirse tekilleştir (edited öncelikli)
            const uniqueByName = new Map();
            (g.photos || []).forEach(p => {
                const prev = uniqueByName.get(p.filename);
                if (!prev || p.stage === 'edited') {
                    uniqueByName.set(p.filename, p);
                }
            });
            const dedupedPhotos = Array.from(uniqueByName.values());

            c.selected = dedupedPhotos.filter(p => p.is_selected).map(p => p.code);
            customers.length = 0;
            customers.push(c);

            const tokenParam = AUTH_TOKEN ? `&token=${encodeURIComponent(AUTH_TOKEN)}` : '';
            activeCustomerPhotos = dedupedPhotos.map(p => ({
                code: p.code,
                filename: p.filename,
                stage: p.stage,
                portrait: p.portrait,
                likes: p.likes || 0,
                url: `${API_BASE}/api/customers/${c.id}/photos/${encodeURIComponent(p.filename)}/preview?stage=${encodeURIComponent(p.stage)}${tokenParam}`
            }));
        }
    }
}

async function handleLogin(e) {
    e.preventDefault();
    document.getElementById('loginError')?.classList.add('hidden');
    if (isBackendMaintenance) {
        applyMaintenanceUI(true, 'Sunucu şu anda bakımda.');
        return;
    }
    try {
        if (currentLoginMode === 'admin') {
            const u = document.getElementById('loginUsername')?.value.trim() || '';
            const p = document.getElementById('loginPassword')?.value || '';
            const res = await fetch(`${API_BASE}/api/auth/admin/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: u, password: p })
            });
            if (!res.ok) return showLoginError(res.status === 401 ? 'Kullanıcı adı veya şifre hatalı.' : `Giriş yapılamadı (hata ${res.status}).`);
            const data = await res.json();
            AUTH_TOKEN = data.token;
            AUTH_ROLE = data.role;
            sessionStorage.setItem('lens_token', AUTH_TOKEN);
            sessionStorage.setItem('lens_role', AUTH_ROLE);
            await loadStateFromBackend();
            document.getElementById('loginScreen')?.classList.add('hidden');
            document.getElementById('clientApp')?.classList.add('hidden');
            document.getElementById('adminApp')?.classList.remove('hidden');
            if (typeof setAdminSection === 'function') setAdminSection('dashboard');
            const st = await (await fetch(`${API_BASE}/api/status`)).json();
            if (!st.thumbnails) showToast('Önizleme kapalı: main.py eski ya da Pillow kurulu değil.', 'alert-triangle');
            return;
        }
        if (currentLoginMode === 'guest') {
            const code = document.getElementById('loginGuestCode')?.value.trim().toUpperCase() || '';
            const res = await fetch(`${API_BASE}/api/auth/guest/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code })
            });
            if (!res.ok) return showLoginError('Geçersiz veya iptal edilmiş misafir kodu.');
            const data = await res.json();
            AUTH_TOKEN = data.token;
            AUTH_ROLE = 'guest';
            isGuestMode = true;
            currentCustomerId = data.customer_id;
            sessionStorage.setItem('lens_customer', currentCustomerId);
            sessionStorage.setItem('lens_token', AUTH_TOKEN);
            sessionStorage.setItem('lens_role', AUTH_ROLE);
            await loadStateFromBackend();
            if (typeof openClientGallery === 'function') openClientGallery();
            return;
        }

        const u = document.getElementById('loginUsername')?.value.trim().toLowerCase() || '';
        const pin = document.getElementById('loginPassword')?.value.trim() || '';
        const res = await fetch(`${API_BASE}/api/auth/customer/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: u, pin })
        });
        if (!res.ok) return showLoginError(res.status === 401 ? 'Kullanıcı adı veya şifre hatalı.' : `Giriş yapılamadı (hata ${res.status}).`);
        const data = await res.json();
        AUTH_TOKEN = data.token;
        AUTH_ROLE = 'customer';
        isGuestMode = false;
        currentCustomerId = data.customer_id;
        sessionStorage.setItem('lens_customer', currentCustomerId);
        sessionStorage.setItem('lens_token', AUTH_TOKEN);
        sessionStorage.setItem('lens_role', AUTH_ROLE);
        await loadStateFromBackend();
        if (typeof openClientGallery === 'function') openClientGallery();
    } catch (_) {
        showLoginError('Sunucuya ulaşılamıyor.');
    }
}

function applyInviteLinkFromUrl() {
    try {
        const params = new URLSearchParams(window.location.search);
        const rawUser = (params.get('u') || params.get('musteri') || params.get('user') || '').trim().toLowerCase();
        if (!rawUser) return;
        const userInput = document.getElementById('loginUsername');
        const pinInput = document.getElementById('loginPassword');
        if (userInput) {
            userInput.dataset.inviteUser = rawUser;
            userInput.value = rawUser;
            userInput.readOnly = true;
            userInput.classList.add('bg-slate-100', 'text-slate-600', 'cursor-not-allowed');
        }
        switchLoginTab('client');
        const subEl = document.getElementById('loginSubtitle');
        if (subEl) subEl.textContent = `${rawUser} galerisi — yalnızca PIN kodunuzu girin`;
        setTimeout(() => pinInput?.focus(), 80);
    } catch (_) {}
}

async function logout() {
    if (typeof closeStory === 'function') closeStory();
    if (AUTH_TOKEN) {
        try { await fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', headers: authHeaders() }); } catch (_) {}
    }
    if (typeof clearHqPrefetchQueue === 'function') clearHqPrefetchQueue();
    AUTH_TOKEN = '';
    AUTH_ROLE = '';
    currentCustomerId = null;
    isGuestMode = false;
    activeCustomerPhotos = [];
    sessionStorage.removeItem('lens_token');
    sessionStorage.removeItem('lens_role');
    sessionStorage.removeItem('lens_customer');
    document.getElementById('adminApp')?.classList.add('hidden');
    document.getElementById('clientApp')?.classList.add('hidden');
    document.getElementById('loginScreen')?.classList.remove('hidden');
    const pInp = document.getElementById('loginPassword');
    if (pInp) pInp.value = '';
    switchLoginTab('client');
}

window.addEventListener('load', async () => {
    currentCustomerId = Number(sessionStorage.getItem('lens_customer')) || null;
    isGuestMode = AUTH_ROLE === 'guest';
    switchLoginTab('client');
    applyInviteLinkFromUrl();
    const maintenance = await checkBackendMaintenance(false);
    if (!maintenance && AUTH_TOKEN) {
        try {
            await loadStateFromBackend();
            if (!AUTH_TOKEN) return await logout();
            if (AUTH_ROLE === 'admin' || AUTH_ROLE === 'staff') {
                document.getElementById('maintenanceScreen')?.classList.add('hidden');
                document.getElementById('loginScreen')?.classList.add('hidden');
                document.getElementById('adminApp')?.classList.remove('hidden');
                if (typeof setAdminSection === 'function') setAdminSection(sessionStorage.getItem('lens_sec') || 'dashboard');
            } else if (currentCustomerId) {
                if (typeof openClientGallery === 'function') openClientGallery();
            } else {
                await logout();
            }
        } catch (err) {
            console.error(err);
            showToast('Sayfa yüklenirken hata oluştu, yenileyin.', 'alert-circle');
        }
    } else if (AUTH_TOKEN && !currentCustomerId && AUTH_ROLE !== 'admin' && AUTH_ROLE !== 'staff') {
        await logout();
    }
    if (window.lucide) lucide.createIcons();
});