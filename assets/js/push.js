// Bildirim izni (müşteri ve yönetici), yalnızca https adresinde
const canPush = location.protocol === 'https:' && 'serviceWorker' in navigator && 'PushManager' in window;
let pushAsked = false;
let pushSaved = '';

async function savePush() {
    const reg = await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    const keyRes = await fetch(`${API_BASE}/api/push/key`);
    if (!keyRes.ok) throw new Error(`Sunucu anahtar vermedi (${keyRes.status}). Sunucu güncel değil.`);
    const { key } = await keyRes.json();
    const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - key.length % 4) % 4));
    const bytes = Uint8Array.from(raw, ch => ch.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription();
    // Sunucu anahtarı değiştiyse eski kayıt işe yaramaz
    if (sub && String(new Uint8Array(sub.options.applicationServerKey || [])) !== String(bytes)) {
        await sub.unsubscribe();
        sub = null;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
    const res = await apiFetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) });
    if (!res.ok) throw new Error(`Telefon sunucuya kaydedilemedi (${res.status}). Yönetici olarak tekrar giriş yapın.`);
}

function askPush() {
    const ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
    const box = document.createElement('div');
    box.className = 'push-ask';
    box.innerHTML = `<div><h3>🔔 Albümünüzün durumunu kaçırmayın</h3><p>${ios && !canPush
        ? 'iPhone’da önce Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye basın ve siteyi o simgeden açın.'
        : 'Seçim, düzenleme, baskı ve teslim haberleri telefonunuza gelsin.'}</p><button type="button" class="lp-save">${canPush ? 'Bildirimlere izin ver' : 'Tamam'}</button><button type="button">Şimdi değil</button></div>`;
    const [allow, later] = box.querySelectorAll('button');
    later.onclick = () => box.remove();
    allow.onclick = async () => {
        box.remove();
        if (!canPush || await Notification.requestPermission() !== 'granted') return;
        savePush().then(() => showToast('Bildirimler açıldı.', 'check-circle')).catch(() => showToast('Bildirim açılamadı.', 'alert-circle'));
    };
    document.body.appendChild(box);
}

setInterval(() => {
    if (!AUTH_TOKEN || !['customer', 'admin'].includes(AUTH_ROLE) || location.protocol !== 'https:') return;
    if (canPush && Notification.permission === 'granted') {
        if (pushSaved !== AUTH_TOKEN) { pushSaved = AUTH_TOKEN; savePush().catch(() => pushSaved = ''); }
    } else if (!pushAsked && !(canPush && Notification.permission === 'denied')) {
        pushAsked = true;
        askPush();
    }
}, 2000);

// Yönetici: müşteride açık/kapalı bilgisi
const _activityLine = activityLine;
activityLine = c => _activityLine(c) + `<div class="text-[10px] font-bold ${c.pushOn ? 'text-emerald-600' : 'text-slate-400'}">${c.pushOn ? '🔔 bildirim açık' : '🔕 bildirim kapalı'}</div>`;

// Yönetici: Ayarlar > Bildirimler
const pushCard = make('div', 'lp-card lp-edit', `<h3>🔔 Telefon bildirimleri</h3>
    <p class="push-info"></p><div class="push-pending"></div>
    <label>Sessiz saatler (bu aralıkta gitmez, sonra gider)</label><div class="lp-chips"><input type="time"><input type="time"></div>
    <p>Değişkenler: {musteri} {tarih} {saat} {mekan} {kalan} {durum} ve kendi değişkenlerin. Boş bıraktığın mesaj gönderilmez.</p>
    <div class="push-stages lp-edit"></div><button type="button" class="lp-save">Kaydet</button>
    <label>Toplu duyuru</label><textarea rows="3"></textarea><button type="button" class="lp-save">Herkese gönder</button>`);
$id('sec-whatsapp').appendChild(pushCard);
const [quietFrom, quietTo] = pushCard.querySelectorAll('input[type="time"]');
const [saveBtn, sendBtn] = pushCard.querySelectorAll(':scope > .lp-save');
const sendJson = (path, method, body) => apiFetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function loadPush(keepText) {
    const res = await apiFetch('/api/push/settings');
    if (!res.ok) return;
    const d = await res.json();
    pushCard.querySelector('.push-info').textContent = d.admin_devices ? `Senin bildirim açık cihaz sayın: ${d.admin_devices}` : 'Sana bildirim gelmesi için telefonundan siteye yönetici olarak girip izin ver.';
    const waiting = pushCard.querySelector('.push-pending');
    waiting.replaceChildren(...d.pending.map(p => {
        const b = make('button', 'lp-note lp-rank1');
        b.type = 'button';
        b.textContent = `${p.name} → ${p.pending} (gitmeyi bekliyor). İptal etmek için dokun`;
        b.onclick = async () => { await apiFetch(`/api/push/pending/${p.id}`, { method: 'DELETE' }); loadPush(true); };
        return b;
    }));
    if (keepText) return;
    quietFrom.value = d.quiet_from;
    quietTo.value = d.quiet_to;
    pushCard.querySelector('.push-stages').replaceChildren(...Object.entries(d.stages).map(([name, text]) => {
        const row = make('div', 'lp-edit', '<label></label><textarea rows="2"></textarea><div class="lp-chips"><button type="button">Telefonuma deneme gönder</button></div>');
        row.querySelector('label').textContent = name;
        const box = row.querySelector('textarea');
        box.value = text;
        box.dataset.stage = name;
        row.querySelector('button').onclick = async () => {
            const r = await sendJson('/api/push/test', 'POST', { text: box.value });
            const count = r.ok ? (await r.json()).count : 0;
            showToast(count ? 'Deneme gönderildi.' : 'Gönderilemedi: telefonunda izin açık mı?', count ? 'check-circle' : 'alert-circle');
        };
        return row;
    }));
}
saveBtn.onclick = async () => {
    const stages = Object.fromEntries([...pushCard.querySelectorAll('[data-stage]')].map(t => [t.dataset.stage, t.value]));
    const res = await sendJson('/api/push/settings', 'PUT', { quiet_from: quietFrom.value, quiet_to: quietTo.value, stages });
    showToast(res.ok ? 'Bildirim ayarları kaydedildi.' : 'Kaydedilemedi.', res.ok ? 'check-circle' : 'alert-circle');
};
sendBtn.onclick = async () => {
    const text = sendBtn.previousElementSibling.value.trim();
    if (!text || !confirm('Bildirimi açık tüm müşterilere gönderilsin mi?')) return;
    const res = await sendJson('/api/push/broadcast', 'POST', { text });
    showToast(res.ok ? `${(await res.json()).count} müşteriye gönderildi.` : 'Gönderilemedi.', res.ok ? 'check-circle' : 'alert-circle');
};

TABS.push(['🔔 Bildirimler', [pushCard]]);
const pushTab = make('button', '');
pushTab.type = 'button';
pushTab.textContent = '🔔 Bildirimler';
pushTab.onclick = () => { settingsTab = TABS.length - 1; showSettings(); loadPush(); };
tabs.appendChild(pushTab);
showSettings();
setInterval(() => { if (AUTH_ROLE === 'admin' && !document.hidden && pushCard.offsetParent) loadPush(true); }, 5000);

// Ayarlar > Sunucu & Yedek: otomatik yedek
const backupCard = make('div', 'lp-card lp-edit', '<h3>💾 Otomatik yedek</h3><p></p><button type="button" class="lp-save">📁 Yedek klasörünü seç (ikinci disk)</button><button type="button" class="lp-save">Şimdi yedekle</button>');
$id('sec-whatsapp').appendChild(backupCard);
serverCards.unshift(backupCard);
const [pickBtn, nowBtn] = backupCard.querySelectorAll('button');
function showBackup(d) {
    backupCard.querySelector('p').textContent = d.error ? `⚠️ Yedek alınamadı: ${d.error}`
        : `Her gün kendiliğinden yedeklenir. Klasör: ${d.folder} · Son yedek: ${d.last || 'henüz yok'} · Saklanan: ${d.count}`;
}
async function backupCall(method, body) {
    const res = await apiFetch('/api/yedek', { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    if (!res.ok) return showToast('Yedek işlemi yapılamadı.', 'alert-circle');
    const d = await res.json();
    showBackup(d);
    if (method !== 'GET') showToast(d.error ? 'Yedek alınamadı.' : 'Yedek alındı.', d.error ? 'alert-circle' : 'check-circle');
}
pickBtn.onclick = () => {
    const input = document.createElement('input');
    pickFolder(input, () => backupCall('PUT', { path: input.value }));
};
nowBtn.onclick = () => backupCall('POST');
new MutationObserver(() => { if (!$id('sec-whatsapp').classList.contains('hidden')) backupCall('GET'); })
    .observe($id('sec-whatsapp'), { attributes: true, attributeFilter: ['class'] });
showSettings();

// Ayarlar > Sunucu & Yedek: disk doluluk halkaları
const diskCard = make('div', 'lp-card', '<h3>💽 Disk durumu</h3><div class="disk-row">Yükleniyor...</div>');
$id('sec-whatsapp').appendChild(diskCard);
serverCards.unshift(diskCard);
async function loadDisks() {
    const res = await apiFetch('/api/disk');
    const row = diskCard.querySelector('.disk-row');
    if (!res.ok) return (row.textContent = 'Disk bilgisi alınamadı. Sunucuyu güncelleyip yeniden başlatın.');
    const gb = n => n >= 1e12 ? (n / 1024 ** 4).toFixed(1) + ' TB' : Math.round(n / 1024 ** 3) + ' GB';
    row.innerHTML = (await res.json()).map(d => {
        const color = d.percent >= 90 ? '#e11d48' : d.percent >= 75 ? '#f59e0b' : '#16a34a';
        return `<div class="disk"><div class="ring" style="background:conic-gradient(${color} ${d.percent}%,#e2e8f0 0)"><span>%${d.percent}</span></div><b>${escapeHtml(d.name)}</b><small>${gb(d.free)} boş / ${gb(d.total)}</small></div>`;
    }).join('');
}
new MutationObserver(() => { if (!$id('sec-whatsapp').classList.contains('hidden')) loadDisks(); })
    .observe($id('sec-whatsapp'), { attributes: true, attributeFilter: ['class'] });
if (AUTH_TOKEN && AUTH_ROLE === 'admin') loadDisks();
showSettings();

// Tek dokunuşla kurulum ve teşhis: hangi adımda takıldığını yazar
async function pushDoctor() {
    const box = make('div', 'push-ask', '<div><h3>🔔 Bildirim testi</h3><div class="push-steps"></div><button type="button" class="lp-save">Kapat</button></div>');
    box.querySelector('button').onclick = () => box.remove();
    document.body.appendChild(box);
    const say = (ok, text) => box.querySelector('.push-steps').appendChild(make('p', '', '')).textContent = `${ok ? '✅' : '❌'} ${text}`;
    // iPhone izin penceresi yalnızca dokunma anında açılır: önce izin iste
    const permission = canPush ? await Notification.requestPermission() : '';
    if (!canPush) return say(false, location.protocol !== 'https:'
        ? 'Bu dosya bilgisayardan açılmış. Telefonda siteyi https adresinden açın.'
        : 'iPhone’da siteyi Safari > Paylaş > Ana Ekrana Ekle ile ekleyip o simgeden açın (iOS 16.4+).');
    if (permission !== 'granted') return say(false, 'İzin kapalı. iPhone Ayarlar > Bildirimler > Lens bölümünden açın.');
    say(true, 'Bildirim izni açık');
    try {
        const status = await (await fetch(`${API_BASE}/api/status`)).json();
        if (status.version !== 21) return say(false, `Sunucu eski sürümde (${status.version || '?'}). Yeni dosyaları C:\\LensStudio\\backend içine kopyalayıp a.bat ile yeniden başlatın.`);
        say(true, 'Sunucu güncel');
        await savePush();
        say(true, 'Bu telefon kaydedildi');
        const res = await apiFetch('/api/push/check', { method: 'POST' });
        if (!res.ok) return say(false, `Deneme gönderilemedi (${res.status}).`);
        const d = await res.json();
        say(d.count > 0, d.count ? 'Deneme bildirimi gönderildi, birkaç saniye içinde gelmeli' : `Gönderilemedi: ${d.error || 'kayıtlı cihaz yok'}`);
    } catch (e) {
        say(false, e.message || 'Sunucuya ulaşılamadı. Bilgisayar, sunucu ve Tailscale açık mı?');
    }
}
function doctorButton() {
    const b = make('button', 'lp-save', '');
    b.type = 'button';
    b.textContent = '📲 Bu telefonda bildirimleri aç ve dene';
    b.onclick = e => { e.stopPropagation(); pushDoctor(); };
    return b;
}
pushCard.querySelector('h3').after(doctorButton());
const _paintPop = paintPop;
paintPop = function () {
    _paintPop();
    pop.prepend(doctorButton());
};
