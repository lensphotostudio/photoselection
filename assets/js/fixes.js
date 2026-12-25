// Klasör seçici (stüdyo bilgisayarındaki klasörleri gezer)
async function pickFolder(input, done) {
    const box = document.createElement('div');
    box.className = 'fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4';
    box.style.zIndex = 100;
    box.innerHTML = '<div class="bg-white rounded-2xl p-4 w-full max-w-md space-y-3"><p class="text-xs font-mono break-all"></p><div class="max-h-72 overflow-y-auto"></div><div class="flex gap-2 justify-end"><button type="button" class="px-4 py-2 rounded-xl border text-xs font-bold">Vazgeç</button><button type="button" class="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold">Bu klasörü seç</button></div></div>';
    const title = box.querySelector('p'), list = box.querySelector('.overflow-y-auto');
    const [cancel, ok] = box.querySelectorAll('button');
    let current = '';
    const open = async path => {
        const res = await apiFetch('/api/fs/list?path=' + encodeURIComponent(path));
        if (!res.ok) return path ? open('') : showToast('Klasörler alınamadı.', 'alert-circle');
        const d = await res.json();
        current = d.path;
        title.textContent = d.path ? `${d.path} (${d.files} fotoğraf/video)` : 'Disk seçin';
        ok.disabled = !d.path;
        list.replaceChildren();
        const row = (label, target) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'block w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-slate-100';
            b.textContent = label;
            b.onclick = () => open(target);
            list.appendChild(b);
        };
        if (d.parent !== null) row('⬅ Geri', d.parent);
        d.dirs.forEach(x => row('📁 ' + x.name, x.path));
    };
    cancel.onclick = () => box.remove();
    ok.onclick = () => { input.value = current; box.remove(); done(); };
    document.body.appendChild(box);
    open(input.value.trim());
}

const _detailForPicker = openCustomerDetail;
openCustomerDetail = function (id) {
    _detailForPicker(id);
    ['hddFolderPathInput', 'designFolderPathInput', 'clipsFolderPathInput'].forEach(key => {
        const input = document.getElementById(key);
        if (!input) return;
        const scan = input.parentElement.querySelector('button');
        input.readOnly = true;
        input.placeholder = 'Henüz klasör seçilmedi';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold shrink-0';
        b.textContent = '📁 Klasör Seç';
        b.onclick = () => pickFolder(input, () => scan.click());
        input.after(b);
    });
};

// Seçim süresi: 15 dk içinde kendin aç, sonrasında izin iste
const canReopen = c => c && !c.locked && c.selectionEnabled && Number(c.lockTimerEnd) > Date.now();
const _requestUnlock = requestUnlock;
requestUnlock = async function () {
    const c = getClient();
    if (!canReopen(c) || isGuestMode) return _requestUnlock();
    const res = await apiFetch(`/api/customers/${c.id}/reopen-selection`, { method: 'POST' });
    if (!res.ok) return _requestUnlock();
    c.lockTimerEnd = null;
    c.status = 'Fotoğraflar yüklendi';
    startLockCountdown(null);
    enterClientSelectionStage();
    renderClientGallery();
    updateLightboxSelectButton();
    showToast('Seçim tekrar açıldı. Bitince yeniden tamamlayın.', 'check-circle');
};
setInterval(() => {
    const open = canReopen(getClient());
    document.querySelectorAll('button').forEach(b => {
        const t = open ? '🔓 Seçimi Aç' : '🔓 Seçim İzni İste';
        if (b.textContent.startsWith('🔓 Seçim') && b.textContent !== t) b.textContent = t;
    });
}, 1000);

// Özet ve hikâyede yalnızca dikey fotoğraflar
const portraitCache = new Map();
function isPortrait(p) {
    if (p.portrait === 0 || p.portrait === 1) return Promise.resolve(p.portrait === 1);
    if (!portraitCache.has(p.url)) portraitCache.set(p.url, new Promise(done => {
        const img = new Image();
        img.onload = () => done(img.naturalHeight > img.naturalWidth);
        img.onerror = () => { portraitCache.delete(p.url); done(false); };
        img.src = p.url;
    }));
    return portraitCache.get(p.url);
}
async function withPortraits(list, run) {
    const flags = await Promise.all(list.map(isPortrait));
    const all = activeCustomerPhotos;
    activeCustomerPhotos = list.filter((_, i) => flags[i]);
    try { run(activeCustomerPhotos.length); } finally { activeCustomerPhotos = all; }
}
const _summary = renderClientSummaryTab;
renderClientSummaryTab = function () {
    const c = getClient();
    if (!c) return;
    withPortraits(activeCustomerPhotos.filter(p => (c.selected || []).includes(p.code)), _summary);
};
const _story = openStory;
openStory = function () {
    withPortraits(activeCustomerPhotos, n => n ? _story() : showToast('Dikey fotoğraf bulunamadı.', 'alert-circle'));
};

// Müşteri penceresi odakla kaymasın (beyaz ekran)
document.querySelector('#customerDetailModal > div').style.overflow = 'clip';
document.head.insertAdjacentHTML('beforeend', '<style>.fx-chip{position:relative}.fx-chip input{position:absolute;inset:0;opacity:0;pointer-events:none}</style>');

// Müşteri detayı sekmeleri + anında kaydetme
let detailTab = 'Durum & Ödeme';
const _detailForTabs = openCustomerDetail;
openCustomerDetail = function (id) {
    _detailForTabs(id);
    const body = document.getElementById('customerDetailBody');
    const names = ['Durum & Ödeme', 'Klasörler', 'Seçim & Mesaj', 'Paket', 'Geçmiş'];
    body.appendChild(historyCard(id));
    const items = [...body.children].map(el => [el,
        el.id === 'historyCard' ? names[4]
            : el.querySelector('#cdStatusSelect') ? names[0]
            : el.querySelector('#hddFolderPathInput, #designFolderPathInput, #clipsFolderPathInput') ? names[1]
            : el.classList.contains('fx-card') ? names[3] : names[2]]);
    const bar = document.createElement('div');
    bar.className = 'flex flex-wrap gap-2';
    const show = name => {
        detailTab = name;
        items.forEach(([el, tab]) => el.classList.toggle('hidden', tab !== name));
        [...bar.children].forEach(b => b.className = 'px-4 py-2 rounded-xl text-xs font-bold ' + (b.textContent === name ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'));
    };
    names.forEach(n => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = n;
        b.onclick = () => show(n);
        bar.appendChild(b);
    });
    body.prepend(bar);
    show(detailTab);
    ['cdStatusSelect', 'cdOpenCheck', 'cdDownloadCheck'].forEach(key => {
        const el = document.getElementById(key);
        if (el) el.onchange = () => saveCustomerDetailChanges(id);
    });
};

// WhatsApp: arka planda gönderim
async function sendWa(url) {
    const u = new URL(url);
    const phone = u.searchParams.get('phone') || u.pathname.replace(/\D/g, '');
    const res = await apiFetch('/api/wa/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, text: u.searchParams.get('text') || '' })
    });
    showToast(res.ok ? 'Mesaj gönderim sırasına alındı.' : 'Mesaj gönderilemedi.', res.ok ? 'check-circle' : 'alert-circle');
}
document.addEventListener('click', e => {
    const a = e.target.closest('a[href*="web.whatsapp.com/send"], a[href*="wa.me/"]');
    if (a) { e.preventDefault(); sendWa(a.href); }
});

const waSection = document.getElementById('sec-whatsapp');
const waBox = document.createElement('div');
waBox.className = 'p-4 rounded-2xl bg-white border border-slate-200 space-y-2 text-xs';
waBox.innerHTML = '<button type="button" class="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold">WhatsApp\'ı Bağla</button><p></p><img alt="QR kod" class="hidden w-56 h-56">';
waSection.before(waBox);
async function waStatus(start = 0) {
    const res = await apiFetch('/api/wa/status?start=' + start);
    const p = waBox.querySelector('p'), img = waBox.querySelector('img');
    if (!res.ok) return (p.textContent = 'Sunucu güncel değil.');
    const d = await res.json();
    const text = { kapali: 'Bağlı değil.', baslatiliyor: 'Başlatılıyor...', qr: 'Telefonda WhatsApp > Bağlı Cihazlar > Cihaz Bağla ile bu kodu okutun.', bagli: 'Bağlı. Mesajlar arka planda gider.', hata: 'Hata: ' + d.error };
    p.textContent = `${text[d.state]} Gönderilen: ${d.sent}, bekleyen: ${d.waiting}${d.failed.length ? ', gönderilemeyen: ' + d.failed.join(', ') : ''}`;
    img.classList.toggle('hidden', d.state !== 'qr');
    if (d.qr) img.src = 'data:image/png;base64,' + d.qr;
}
waBox.querySelector('button').onclick = () => waStatus(1);
const syncWa = () => waBox.classList.toggle('hidden', waSection.classList.contains('hidden'));
new MutationObserver(syncWa).observe(waSection, { attributes: true, attributeFilter: ['class'] });
syncWa();
setInterval(() => { if (AUTH_ROLE === 'admin' && !waBox.classList.contains('hidden') && waBox.offsetParent) waStatus(); }, 4000);

// Eski sunucu çalışıyorsa uyar
setTimeout(async () => {
    try {
        const d = await (await fetch(`${API_BASE}/api/status`)).json();
        if (d.version !== 17) document.body.insertAdjacentHTML('afterbegin', '<div style="position:fixed;bottom:0;left:0;right:0;z-index:200;background:#b91c1c;color:#fff;padding:10px;text-align:center;font-weight:700">Sunucu eski sürümde: yeni sunucu klasörünü kopyalayıp yeniden başlatın. Ayarlar aksi halde kaydedilmez.</div>');
    } catch (_) {}
}, 1500);

// Kota dolmadan tamamlarken uyar
const _complete = completeClientSelection;
completeClientSelection = function () {
    const c = getClient();
    const left = c ? c.quota - (c.selected || []).length : 0;
    if (left > 0 && !isClientSelectionLocked(c) && !confirm(`${left} hakkınız daha var, emin misiniz?`)) return;
    return _complete();
};

// Hatırlatmalarda tek onay düğmesi
const _renderNotifications = renderNotifications;
renderNotifications = function () {
    _renderNotifications();
    const list = notifFilter === 'all' ? notifications : notifications.filter(n => n.level === notifFilter);
    [...document.getElementById('notificationsList').children].forEach((row, i) => {
        const action = String(list[i]?.action);
        if (action.startsWith('info_')) {
            const [ok, later, send] = row.querySelectorAll('button');
            ok.textContent = 'Tamam';
            later.remove();
            send?.remove();
            return;
        }
        if (!action.startsWith('remind_')) return;
        const [yes, later, send] = row.querySelectorAll('button');
        yes.remove();
        later.textContent = 'Ertele';
        if (send) send.textContent = 'Onayla ve Gönder';
    });
};
