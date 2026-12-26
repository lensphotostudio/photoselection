// Karşılaştırma düğmesi: yan yana iki fotoğraf
const COMPARE_ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" style="display:block"><rect x="3" y="4" width="7.5" height="16" rx="2"/><rect x="13.5" y="4" width="7.5" height="16" rx="2"/></svg>';
// Teslim süresi sayacı
function lateBadge(c) {
    const limit = { 'Düzenleme yapılıyor': 7, 'Baskıda': 10 }[c.status];
    const days = Math.floor((Date.now() - new Date(c.stageAt)) / 86400000);
    return limit && days > limit ? `<div class="mt-1 text-[10px] font-bold text-rose-600">⏰ ${days} gündür bekliyor</div>` : '';
}

// Misafir beğenileri ve fotoğraf karşılaştırma
let voter = localStorage.getItem('lens_voter');
if (!voter) localStorage.setItem('lens_voter', voter = Math.random().toString(36).slice(2) + Date.now().toString(36));
const myLikes = new Set(JSON.parse(localStorage.getItem('lens_likes') || '[]'));
let compareFirst = null;

function chip(text, onclick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'px-2 py-1 rounded-full bg-white/90 shadow text-[11px] font-bold text-slate-800';
    b.textContent = text;
    b.onclick = e => { e.stopPropagation(); onclick(b); };
    return b;
}

function decorateCards() {
    const c = getClient();
    if (!c) return;
    document.querySelectorAll('img[decoding="async"]').forEach(img => {
        const p = activeCustomerPhotos.find(x => x.filename === img.alt);
        const holder = img.parentElement;
        if (!p || holder.querySelector('.card-tools')) return;
        const tools = document.createElement('div');
        tools.className = 'card-tools absolute bottom-1.5 left-1.5 right-1.5 flex justify-between gap-1';
        const key = c.id + '/' + p.filename;
        if (isGuestMode) {
            const label = () => `${myLikes.has(key) ? '❤️' : '🤍'} ${p.likes || ''}`;
            tools.append(chip(label(), async b => {
                const res = await apiFetch(`/api/customers/${c.id}/photos/${encodeURIComponent(p.filename)}/like`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ voter })
                });
                if (!res.ok) return showToast('Beğeni kaydedilemedi.', 'alert-circle');
                const d = await res.json();
                p.likes = d.likes;
                d.liked ? myLikes.add(key) : myLikes.delete(key);
                localStorage.setItem('lens_likes', JSON.stringify([...myLikes]));
                b.textContent = label();
            }));
        } else {
            const info = document.createElement('span');
            info.className = p.likes ? 'px-2 py-1 rounded-full bg-rose-600 text-white text-[10px] font-bold' : '';
            info.textContent = p.likes ? `❤ ${p.likes} misafir beğendi` : '';
            tools.append(info);
            if (!isClientSelectionLocked(c)) {
                const cmp = chip('', () => pickCompare(p));
                cmp.title = 'İki fotoğrafı karşılaştır';
                cmp.setAttribute('aria-label', cmp.title);
                cmp.innerHTML = compareFirst === p.code ? '1. seçildi' : COMPARE_ICON;
                tools.append(cmp);
            }
        }
        holder.appendChild(tools);
    });
}
const _galleryCards = renderClientGallery;
renderClientGallery = function () { _galleryCards(); decorateCards(); };
new MutationObserver(decorateCards).observe(document.getElementById('clientApp'), { childList: true, subtree: true });

function pickCompare(p) {
    const first = activeCustomerPhotos.find(x => x.code === compareFirst);
    if (!first || first === p) {
        compareFirst = first ? null : p.code;
        renderClientGallery();
        if (compareFirst) showToast('Şimdi ikinci fotoğrafta karşılaştır düğmesine basın.', 'check-circle');
        return;
    }
    compareFirst = null;
    const box = document.createElement('div');
    box.className = 'fixed inset-0 bg-black/95 flex flex-col p-3 gap-3';
    box.style.zIndex = 90;
    const row = document.createElement('div');
    row.className = 'flex-1 min-h-0 grid grid-cols-2 gap-2';
    [first, p].forEach((photo, i, pair) => {
        const col = document.createElement('div');
        col.className = 'min-h-0 flex flex-col items-center gap-2';
        const img = document.createElement('img');
        img.src = photo.url + '&hq=2';
        img.className = 'flex-1 min-h-0 w-full object-contain';
        col.append(img, chip('✓ Bunu seç', async () => {
            const other = pair[1 - i];
            box.remove();
            const chosen = () => getClient().selected || [];
            if (chosen().includes(other.code)) await toggleClientPhoto(other.code);
            if (!chosen().includes(photo.code)) await toggleClientPhoto(photo.code);
            renderClientGallery();
        }));
        row.appendChild(col);
    });
    box.append(row, chip('Kapat', () => { box.remove(); renderClientGallery(); }));
    document.body.appendChild(box);
}

// Teslimden sonra Google yorum düğmesi
const REVIEW_URL = 'https://g.page/r/CS-C4p9g37R2EBM/review';
const _stageSync = syncClientStageVisibility;
syncClientStageVisibility = function () {
    _stageSync();
    const c = getClient();
    let a = document.getElementById('reviewLink');
    if (!a) {
        a = document.createElement('a');
        a.id = 'reviewLink';
        a.href = REVIEW_URL;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = "⭐ Bizi Google'da değerlendirin";
        a.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:30;white-space:nowrap;background:#2563eb;color:#fff;padding:12px 20px;border-radius:99px;font-weight:800;font-size:13px';
        document.getElementById('clientApp').appendChild(a);
    }
    a.classList.toggle('hidden', isGuestMode || !c || c.status !== 'Teslim edildi' || clientStage === 'selection');
};

// Stüdyo kartı: seçim ekranının üstünde küçük bağlantılar
const studioBar = document.createElement('div');
studioBar.className = 'flex justify-end gap-3 px-4 pt-1.5 text-[11px] font-bold text-slate-500';
document.querySelector('#clientApp > header').prepend(studioBar);
async function loadStudio() {
    const res = await fetch(`${API_BASE}/api/studio`);
    if (!res.ok) return {};
    const d = await res.json();
    let phone = (d.whatsapp || '').replace(/\D/g, '');
    if (phone.startsWith('0')) phone = '9' + phone;
    else if (phone.length === 10) phone = '90' + phone;
    studioBar.replaceChildren();
    [['📷 Instagram', d.instagram && 'https://instagram.com/' + encodeURIComponent(d.instagram.replace(/^.*instagram\.com\/|^@|\/.*$/g, ''))],
     ['💬 WhatsApp', phone && 'https://api.whatsapp.com/send?phone=' + phone],
     ['📍 Yol tarifi', /^https:\/\//.test(d.maps) && d.maps]].forEach(([label, href]) => {
        if (!href) return;
        const a = Object.assign(document.createElement('a'), { textContent: label, href, target: '_blank', rel: 'noopener' });
        studioBar.appendChild(a);
    });
    return d;
}

// Yönetici: stüdyo bilgileri formu
const studioForm = document.createElement('div');
studioForm.className = 'p-4 rounded-2xl bg-white border border-slate-200 space-y-2';
studioForm.innerHTML = '<b class="text-sm">Stüdyo Kartı</b><input class="fx-input" placeholder="Instagram kullanıcı adı"><input class="fx-input" placeholder="WhatsApp numarası"><input class="fx-input" placeholder="Google Haritalar linki (https://...)"><button type="button" class="fx-save">Kaydet</button>';
document.getElementById('sec-whatsapp').after(studioForm);
const studioInputs = studioForm.querySelectorAll('input');
studioForm.querySelector('button').onclick = async () => {
    const [instagram, whatsapp, maps] = [...studioInputs].map(i => i.value);
    const res = await apiFetch('/api/studio', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ instagram, whatsapp, maps }) });
    showToast(res.ok ? 'Stüdyo bilgileri kaydedildi.' : 'Kaydedilemedi.', res.ok ? 'check-circle' : 'alert-circle');
    loadStudio();
};
const syncStudio = () => studioForm.classList.toggle('hidden', document.getElementById('sec-whatsapp').classList.contains('hidden'));
new MutationObserver(syncStudio).observe(document.getElementById('sec-whatsapp'), { attributes: true, attributeFilter: ['class'] });
syncStudio();
loadStudio().then(d => ['instagram', 'whatsapp', 'maps'].forEach((k, i) => studioInputs[i].value = d?.[k] || '')).catch(() => {});

// Muhasebe: sezon özeti
const _accounting = renderAccounting;
renderAccounting = function () {
    _accounting();
    let box = document.getElementById('seasonBox');
    if (!box) {
        box = document.createElement('div');
        box.id = 'seasonBox';
        box.className = 'p-4 rounded-2xl bg-white border border-slate-200 space-y-2 text-xs';
        document.getElementById('sec-accounting').appendChild(box);
    }
    const year = String(new Date().getFullYear());
    const jobs = customers.filter(c => (c.date || '').startsWith(year));
    const sum = (list, f) => list.reduce((t, x) => t + (f(x) || 0), 0);
    const income = sum(jobs, c => c.price);
    const spent = sum(expenses.filter(e => (e.date || '').startsWith(year)), e => e.amount);
    const top = key => Object.entries(jobs.reduce((m, c) => (m[key(c)] = (m[key(c)] || 0) + (c.price || 0), m), {})).sort((a, b) => b[1] - a[1])[0];
    const pack = top(c => c.packageName);
    const month = top(c => new Date(c.date + 'T00:00:00').toLocaleDateString('tr-TR', { month: 'long' }));
    const rows = [['Çekim sayısı', jobs.length], ['Toplam iş', formatMoney(income)], ['Tahsil edilen', formatMoney(sum(jobs, c => c.paid))],
        ['Alacak', formatMoney(sum(jobs, c => Math.max(0, c.price - c.paid)))], ['Gider', formatMoney(spent)], ['Tahmini kâr', formatMoney(income - spent)],
        ['En çok kazandıran paket', pack ? pack[0] : '-'], ['En kazançlı ay', month ? month[0] : '-']];
    box.innerHTML = `<b class="text-sm">${year} Sezon Özeti</b>` + rows.map(([k, v]) => `<div class="flex justify-between border-t border-slate-100 pt-1"><span>${k}</span><b>${escapeHtml(String(v))}</b></div>`).join('');
};

// Son görülme, seçim ilerlemesi ve hareket geçmişi
function timeAgo(iso) {
    if (!iso) return 'hiç girmedi';
    const min = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
    if (min < 2) return 'az önce girdi';
    if (min < 60) return `${min} dakika önce girdi`;
    if (min < 1440) return `${Math.floor(min / 60)} saat önce girdi`;
    return `${Math.floor(min / 1440)} gün önce girdi`;
}
function activityLine(c) {
    const pct = c.quota > 0 ? Math.min(100, Math.round(c.selectedCount / c.quota * 100)) : 0;
    return `<div class="text-[11px] text-slate-500">${timeAgo(c.lastSeen)}</div>
        <div class="w-32 h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1"><div class="h-full bg-brand-600" style="width:${pct}%"></div></div>
        <div class="text-[10px] font-bold text-slate-600">${c.selectedCount}/${c.quota} seçildi</div>`;
}
function historyCard(id) {
    const card = document.createElement('div');
    card.id = 'historyCard';
    card.className = 'p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1';
    card.textContent = 'Yükleniyor...';
    apiFetch(`/api/customers/${id}/activity`).then(async res => {
        if (!res.ok) return (card.textContent = 'Geçmiş alınamadı.');
        const rows = await res.json();
        card.innerHTML = rows.length
            ? rows.map(r => `<div class="flex justify-between gap-3 border-b border-slate-200 pb-1"><span><b>${escapeHtml(r.who)}</b> ${escapeHtml(r.action)}</span><span class="shrink-0 text-slate-500">${new Date(r.at).toLocaleString('tr-TR')}</span></div>`).join('')
            : 'Henüz hareket yok.';
    });
    return card;
}

// Müşteri tarafı: ne yaptığını 10 saniyede bir bildirir
function currentDoing() {
    const open = id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
    if (document.getElementById('storyOverlay')) return 'Hikâyesini izliyor';
    if (open('lightboxModal')) return `Fotoğrafı büyüttü: ${activeCustomerPhotos[lightboxIndex]?.filename || ''}`;
    if (clientStage === 'welcome') return 'Karşılama ekranında';
    if (clientStage === 'submitted') return 'Seçimini tamamladı ekranında';
    const tab = document.querySelector('.ctab-btn.bg-brand-600')?.textContent.trim();
    return tab ? `${tab} sekmesinde` : 'Fotoğraflara bakıyor';
}
setInterval(() => {
    if (!AUTH_TOKEN || document.hidden || !['customer', 'guest'].includes(AUTH_ROLE) || !getClient()) return;
    apiFetch('/api/ping', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doing: currentDoing() }) }).catch(() => {});
}, 10000);

// Genel Bakış: İşlemde olanlar, aşamalar ve son hareketler (yan yana sekmeler)
const liveCard = document.createElement('div');
liveCard.className = 'p-4 rounded-2xl bg-white border border-slate-200 space-y-3';
liveCard.innerHTML = '<div class="flex flex-wrap gap-2"></div><div class="space-y-2 text-xs"></div>';
document.getElementById('sec-dashboard').appendChild(liveCard);
let liveTab = 0;
let liveData = { online: [], recent: [] };
const byStatus = (...list) => c => list.includes(c.status);
const liveTabs = [
    ['İşlemde olanlar'],
    ['Fotoğraflar yüklendi', c => c.status === 'Fotoğraflar yüklendi' && !c.selectedCount],
    ['Seçim yapıyor', c => c.status === 'Fotoğraflar yüklendi' && c.selectedCount > 0],
    ['Seçim tamamlandı', byStatus('Seçim tamamlandı', 'Düzenleme yapılıyor')],
    ['Tasarım gönderildi', byStatus('Tasarım onay bekliyor')],
    ['Tasarım onaylandı', byStatus('Tasarım onaylandı', 'Baskıda', 'Teslimata hazır')],
    ['Teslim edildi', byStatus('Teslim edildi')],
    ['Son hareketler']
];
const liveButtons = liveTabs.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.onclick = () => { liveTab = i; paintLive(); };
    liveCard.firstElementChild.appendChild(b);
    return b;
});
function liveRow(id, left, right) {
    return `<div onclick="openCustomerDetail(${Number(id)})" class="flex justify-between gap-3 p-3 rounded-xl bg-slate-50 cursor-pointer"><span>${left}</span><span class="shrink-0 font-bold text-slate-500">${right}</span></div>`;
}
function paintLive() {
    liveButtons.forEach((b, i) => {
        const [name, match] = liveTabs[i];
        const count = match ? customers.filter(match).length : i === 0 ? liveData.online.length : null;
        b.textContent = count === null ? name : `${name} (${count})`;
        b.className = 'px-3 py-2 rounded-xl text-xs font-bold ' + (i === liveTab ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600');
    });
    const [name, match] = liveTabs[liveTab];
    let rows;
    if (match) {
        rows = customers.filter(match).map(c => liveRow(c.id, `<b>${escapeHtml(c.name)}</b> · ${escapeHtml(liveTab === 2 ? 'Seçim yapıyor' : c.status)}`, `${c.selectedCount}/${c.quota} seçildi`));
    } else if (liveTab === 0) {
        rows = liveData.online.map(r => liveRow(r.id, `🟢 <b>${escapeHtml(r.name)}</b> (${escapeHtml(r.who)}) · ${escapeHtml(r.doing)}`, `${r.count}/${r.quota} seçildi`));
    } else {
        rows = liveData.recent.map(r => liveRow(r.id, `<b>${escapeHtml(r.name)}</b> (${escapeHtml(r.who)}) · ${escapeHtml(r.action)}`, new Date(r.at).toLocaleString('tr-TR')));
    }
    const empty = match ? `${name} aşamasında müşteri yok.` : liveTab ? 'Henüz hareket yok.' : 'Şu an içeride kimse yok.';
    liveCard.lastElementChild.innerHTML = rows.length ? rows.join('') : `<div class="text-center text-slate-400 py-4">${escapeHtml(empty)}</div>`;
}
async function loadLive() {
    if (!AUTH_TOKEN || AUTH_ROLE !== 'admin' || document.hidden || !liveCard.offsetParent) return;
    const [live, list] = await Promise.all([apiFetch('/api/live'), apiFetch('/api/customers')]);
    if (live.ok) liveData = await live.json();
    if (list.ok) customers.splice(0, customers.length, ...(await list.json()).map(mapCustomerRow));
    paintLive();
}
paintLive();
setInterval(() => loadLive().catch(() => {}), 5000);
