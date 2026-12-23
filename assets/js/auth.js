async function sha256Hex(text) {
    const data = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function ensureVaultHashInitialized() {
    if (!localStorage.getItem(VAULT_HASH_KEY)) {
        const defaultHash = await sha256Hex(VAULT_KEY_PLAIN);
        localStorage.setItem(VAULT_HASH_KEY, defaultHash);
    }
}

async function openSecretVault() {
    await ensureVaultHashInitialized();
    const modal = document.getElementById('secretVaultModal');
    if (!modal) return;
    vaultUnlocked = false;
    document.getElementById('vaultUnlockStep').classList.remove('hidden');
    document.getElementById('vaultEditStep').classList.add('hidden');
    document.getElementById('vaultKeyInput').value = '';
    modal.classList.remove('hidden');
    setTimeout(() => document.getElementById('vaultKeyInput').focus(), 60);
    lucide.createIcons();
}

function closeSecretVault() {
    document.getElementById('secretVaultModal')?.classList.add('hidden');
    vaultUnlocked = false;
}

async function unlockSecretVault() {
    const input = (document.getElementById('vaultKeyInput')?.value || '').trim();
    if (!input) return showToast('Anahtar girin.', 'alert-circle');
    const savedHash = localStorage.getItem(VAULT_HASH_KEY);
    const enteredHash = await sha256Hex(input);
    if (enteredHash !== savedHash) return showToast('Kasa anahtarı hatalı!', 'shield-alert');
    vaultUnlocked = true;
    document.getElementById('vaultUnlockStep').classList.add('hidden');
    document.getElementById('vaultEditStep').classList.remove('hidden');
    document.getElementById('loginServerUrlInput').value = FUNNEL_URL || DEFAULT_TUNNEL_URL;
    document.getElementById('loginServerActiveHint').textContent = `Aktif API: ${API_BASE}`;
    lucide.createIcons();
}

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
    if (!vaultUnlocked) return;
    const raw = (document.getElementById('loginServerUrlInput')?.value || '').trim().replace(/\/+$/, '');
    if (!raw || !/^https?:\/\//i.test(raw)) return showToast('Geçerli bir http/https adresi girin.', 'alert-circle');
    FUNNEL_URL = raw;
    localStorage.setItem('lens_funnel_url', raw);
    API_BASE = IS_LOCAL_PREVIEW ? 'http://127.0.0.1:8000' : raw;
    document.getElementById('loginServerActiveHint').textContent = `Aktif API: ${API_BASE}`;
    showToast('Tünel adresi kaydedildi, test ediliyor...', 'check-circle');
    checkBackendMaintenance(true);
}

function resetLoginServerUrl() {
    if (!vaultUnlocked) return;
    localStorage.removeItem('lens_funnel_url');
    FUNNEL_URL = DEFAULT_TUNNEL_URL;
    API_BASE = IS_LOCAL_PREVIEW ? 'http://127.0.0.1:8000' : FUNNEL_URL;
    document.getElementById('loginServerUrlInput').value = FUNNEL_URL;
    document.getElementById('loginServerActiveHint').textContent = `Aktif API: ${API_BASE}`;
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
        document.getElementById('maintenanceScreenText').textContent = message || 'Stüdyo sunucusu şu anda bakımda. Lütfen daha sonra tekrar deneyin.';
        document.getElementById('maintenanceScreenTime').textContent = 'Son kontrol: ' + new Date().toLocaleTimeString('tr-TR');
        mScreen.classList.remove('hidden');
        loginScreen.classList.add('hidden');
        adminApp.classList.add('hidden');
        clientApp.classList.add('hidden');
    } else {
        mScreen.classList.add('hidden');
        const hasActiveSession = Boolean(AUTH_TOKEN && (AUTH_ROLE === 'admin' || AUTH_ROLE === 'staff' || currentCustomerId));
        if (!hasActiveSession) {
            loginScreen.classList.remove('hidden');
            adminApp.classList.add('hidden');
            clientApp.classList.add('hidden');
        }
    }
    lucide.createIcons();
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
    document.getElementById('loginError').classList.add('hidden');
    const isAdmin = mode === 'admin';
    const isGuest = mode === 'guest';
    document.getElementById('loginTabsWrap').classList.toggle('hidden', isAdmin);
    document.getElementById('adminBackToClientWrap').classList.toggle('hidden', !isAdmin);
    document.getElementById('tabClientLogin').className = mode === 'client' ? 'py-2 rounded-lg text-xs font-bold transition bg-white text-brand-600 shadow-sm' : 'py-2 rounded-lg text-xs font-semibold transition text-slate-500 hover:text-slate-700';
    document.getElementById('tabGuestLogin').className = isGuest ? 'py-2 rounded-lg text-xs font-bold transition bg-white text-brand-600 shadow-sm' : 'py-2 rounded-lg text-xs font-semibold transition text-slate-500 hover:text-slate-700';
    document.getElementById('loginTitle').textContent = isAdmin ? 'Yönetici Girişi' : (isGuest ? 'Misafir Galerisi' : 'Müşteri Girişi');
    document.getElementById('loginSubtitle').textContent = isAdmin ? 'SQLite & HDD Yönetim Paneli' : (isGuest ? 'Sadece görüntüleme ve indirme izni' : 'Fotoğraflarınızı seçin ve indirin');
    document.getElementById('usernameFieldWrap').classList.toggle('hidden', isGuest);
    document.getElementById('guestCodeFieldWrap').classList.toggle('hidden', !isGuest);
    document.getElementById('passwordFieldWrap').classList.toggle('hidden', isGuest);
    document.getElementById('rememberMeWrap').classList.toggle('hidden', isGuest);
    document.getElementById('loginUsername').required = !isGuest;
    document.getElementById('loginPassword').required = !isGuest;
    document.getElementById('loginGuestCode').required = isGuest;
    document.getElementById('loginSubmitBtn').textContent = isGuest ? 'MİSAFİR OLARAK GİR' : 'GÜVENLİ GİRİŞ';
    lucide.createIcons();
}

function showLoginError(msg) {
    document.getElementById('loginErrorText').textContent = msg;
    document.getElementById('loginError').classList.remove('hidden');
}

function mapCustomerRow(r) {
    return {
        id: r.id,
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
        status: r.status || 'Rezervasyon alındı',
        price: Number(r.price || 0),
        paid: Number(r.paid || 0),
        coverCode: r.cover_code || '',
        canvasCode: r.canvas_code || '',
        hddPath: r.hdd_path || '',
        designFolderPath: r.design_folder_path || '',
        designApproved: Boolean(r.design_approved),
        notes: Array.isArray(r.notes_json) ? r.notes_json : [],
        designPages: Array.isArray(r.design_pages_json) ? r.design_pages_json : [],
        guestCodes: (r.guest_invites || []).filter(g => !g.is_revoked).map(g => g.code),
        selected: []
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
            pRows.forEach(p => packages.push({ id: p.id, name: p.name, desc: p.description, quota: Number(p.quota || 0), selectionEnabled: Boolean(p.selection_enabled), defaultPrice: Number(p.default_price || 0) }));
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
            nRows.forEach(n => notifications.push({ id: n.id, level: n.level, title: n.title, customer: n.customer_name, phone: n.phone, desc: n.description, sent: Boolean(n.sent), whatsappDraft: n.whatsapp_draft }));
        }
    } else if (currentCustomerId) {
        const galRes = await apiFetch(`/api/customers/${currentCustomerId}/gallery`);
        if (galRes.ok) {
            const g = await galRes.json();
            const c = mapCustomerRow({ ...g.customer, guest_invites: g.guest_invites });

            // Aynı dosya adı hem raw hem edited olarak gelirse tekilleştir (edited öncelikli)
            const uniqueByName = new Map();
            (g.photos || []).forEach(p => {
                const existing = uniqueByName.get(p.filename);
                if (!existing || p.stage === 'edited') {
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
                url: `${API_BASE}/api/customers/${c.id}/photos/${encodeURIComponent(p.filename)}/preview?stage=${encodeURIComponent(p.stage)}${tokenParam}`
            }));
        }
    }
}

async function handleLogin(e) {
    e.preventDefault();
    document.getElementById('loginError').classList.add('hidden');
    if (isBackendMaintenance) {
        applyMaintenanceUI(true, 'Sunucu şu anda bakımda.');
        return;
    }
    try {
        if (currentLoginMode === 'admin') {
            const u = document.getElementById('loginUsername').value.trim();
            const p = document.getElementById('loginPassword').value;
            const res = await fetch(`${API_BASE}/api/auth/admin/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: u, password: p })
            });
            if (!res.ok) return showLoginError(`Giriş yapılamadı: bilgiler hatalı olabilir veya sunucu adresi yanlış (${res.status}).`);
            const data = await res.json();
            AUTH_TOKEN = data.token;
            AUTH_ROLE = data.role;
            sessionStorage.setItem('lens_token', AUTH_TOKEN);
            sessionStorage.setItem('lens_role', AUTH_ROLE);
            await loadStateFromBackend();
            document.getElementById('loginScreen').classList.add('hidden');
            document.getElementById('clientApp').classList.add('hidden');
            document.getElementById('adminApp').classList.remove('hidden');
            setAdminSection('dashboard');
            return;
        }
        if (currentLoginMode === 'guest') {
            const code = document.getElementById('loginGuestCode').value.trim().toUpperCase();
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
            sessionStorage.setItem('lens_token', AUTH_TOKEN);
            sessionStorage.setItem('lens_role', AUTH_ROLE);
            await loadStateFromBackend();
            openClientGallery();
            return;
        }
        const u = document.getElementById('loginUsername').value.trim().toLowerCase();
        const pin = document.getElementById('loginPassword').value.trim();
        const res = await fetch(`${API_BASE}/api/auth/customer/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: u, pin })
        });
        if (!res.ok) return showLoginError('Galeri hesabı veya PIN kodu hatalı.');
        const data = await res.json();
        AUTH_TOKEN = data.token;
        AUTH_ROLE = 'customer';
        isGuestMode = false;
        currentCustomerId = data.customer_id;
        sessionStorage.setItem('lens_token', AUTH_TOKEN);
        sessionStorage.setItem('lens_role', AUTH_ROLE);
        await loadStateFromBackend();
        openClientGallery();
    } catch (_) {
        showLoginError('Sunucuya ulaşılamıyor.');
    }
}

async function logout() {
    if (AUTH_TOKEN) {
        try { await fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', headers: authHeaders() }); } catch (_) {}
    }
    AUTH_TOKEN = '';
    AUTH_ROLE = '';
    currentCustomerId = null;
    isGuestMode = false;
    activeCustomerPhotos = [];
    sessionStorage.removeItem('lens_token');
    sessionStorage.removeItem('lens_role');
    document.getElementById('adminApp').classList.add('hidden');
    document.getElementById('clientApp').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('loginPassword').value = '';
    switchLoginTab('client');
}

window.addEventListener('load', async () => {
    switchLoginTab('client');
    const maintenance = await checkBackendMaintenance(false);
    if (!maintenance && AUTH_TOKEN) {
        try {
            await loadStateFromBackend();
            if (AUTH_ROLE === 'admin' || AUTH_ROLE === 'staff') {
                document.getElementById('maintenanceScreen').classList.add('hidden');
                document.getElementById('loginScreen').classList.add('hidden');
                document.getElementById('adminApp').classList.remove('hidden');
                setAdminSection('dashboard');
            } else if (currentCustomerId) {
                openClientGallery();
            } else {
                await logout();
            }
        } catch (_) {
            await logout();
        }
    } else if (AUTH_TOKEN && !currentCustomerId && AUTH_ROLE !== 'admin' && AUTH_ROLE !== 'staff') {
        await logout();
    }
    lucide.createIcons();
});