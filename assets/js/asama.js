// Aşama değişince "müşteriye WhatsApp gönderilsin mi?" diye sorar
const STAGE_MESSAGES = {
    'Fotoğraflar yüklendi': 'gallery_ready', 'Seçim tamamlandı': 'stage_selected',
    'Düzenleme yapılıyor': 'confirm_editing', 'Tasarım onay bekliyor': 'design_ready',
    'Tasarım onaylandı': 'stage_approved',
    'Baskıda': 'confirm_printing', 'Teslimata hazır': 'stage_ready', 'Teslim edildi': 'confirm_delivered'
};
const FALLBACK_TEXT = {
    gallery_ready: 'Merhaba {musteri}, fotoğraflarınız yüklendi. Seçim yapabilirsiniz.\nLink: {link}\nPIN: {pin}',
    reminder_selection: 'Merhaba {musteri}, fotoğraf seçiminizi bekliyoruz. {link}',
    unlock_selection: 'Merhaba {musteri}, seçiminiz tekrar açıldı. {link}',
    stage_selected: 'Merhaba {musteri}, seçiminiz bize ulaştı. Teşekkür ederiz 💙',
    confirm_editing: 'Merhaba {musteri}, fotoğraflarınız tasarıma alındı ✨',
    design_ready: 'Merhaba {musteri}, albüm tasarımınız onayınızı bekliyor. {link}',
    stage_approved: 'Merhaba {musteri}, tasarım onayınızı aldık. Albümünüz baskıya hazırlanıyor ✅',
    confirm_printing: 'Merhaba {musteri}, albümünüz baskıya gönderildi 🖨️',
    stage_ready: 'Merhaba {musteri}, albümünüz hazır! Teslim alabilirsiniz 🎁',
    confirm_delivered: 'Merhaba {musteri}, bizi tercih ettiğiniz için teşekkür ederiz 🤍',
    payment_reminder: 'Merhaba {musteri}, kalan bakiyeniz: {kalan}.',
    event_soon: 'Merhaba {musteri}, {tarih} tarihindeki çekimimize az kaldı 📸 Saat: {saat}. Görüşmek üzere!',
    remind_review: 'Merhaba {musteri}, değerlendirmeniz bizi mutlu eder: {yorum}',
    remind_anniv: 'Merhaba {musteri}, yıl dönümünüz kutlu olsun 💐'
};
// Her aşamanın şablonu listede, aşama sırasıyla yerinde dursun
[['confirm_editing', 'stage_selected', '✅ Seçim tamamlandı'],
 ['confirm_printing', 'stage_approved', '👍 Tasarım onaylandı'],
 ['confirm_delivered', 'stage_ready', '📦 Teslimata hazır']].forEach(([before, key, label]) =>
    messages.splice(messages.findIndex(m => m.keys[0] === before), 0, { label, base: label, keys: [key] }));
// Ayarlardaki BÜTÜN mesajlar gönderim penceresinde de görünsün
const _storeAll = storeLocal;
storeLocal = function () {
    messages.forEach(m => { if (!drafts[m.keys[0]]) m.keys.forEach(k => drafts[k] = FALLBACK_TEXT[m.keys[0]] || ''); });
    _storeAll();
    const t = getWaTemplates(), all = {};
    messages.forEach(m => all[m.keys[0]] = { label: m.label, text: drafts[m.keys[0]] });
    Object.keys(t).forEach(k => { if (k.startsWith('ozel_') && !all[k]) all[k] = t[k]; });
    localStorage.setItem(WA_TEMPLATES_STORAGE_KEY, JSON.stringify(all));
};

let knownStages = null;
// Bekleyen sorular sayfa yenilense de kaybolmaz
let stageQueue = [];
try { stageQueue = JSON.parse(localStorage.getItem('lens_stage_jobs') || '[]'); } catch (_) {}
const saveJobs = () => { try { localStorage.setItem('lens_stage_jobs', JSON.stringify(stageQueue)); } catch (_) {} };
const _loadState = loadStateFromBackend;
loadStateFromBackend = async function () {
    await _loadState();
    if (AUTH_ROLE !== 'admin') { knownStages = null; return; }
    if (!customers.length) return;
    const now = new Map(customers.map(c => [c.id, c.status]));
    if (knownStages) {
        customers.forEach(c => {
            const before = knownStages.get(c.id);
            if (before !== undefined && before !== c.status && STAGE_MESSAGES[c.status] && c.phone) {
                stageQueue = stageQueue.filter(j => j.id !== c.id).concat({ id: c.id, status: c.status });
                saveJobs();
                popCard(c);
            }
        });
    }
    knownStages = now;
    paintBadge();
};

// Sağ üstte küçük kart: tıklanınca bildirim paneli açılmadan soru ekranı gelir
function popCard(c) {
    const card = make('button', 'st-toast', `<b>💬 ${escapeHtml(c.name)}</b><span>${escapeHtml(c.status)} · Haber vermek için dokunun</span>`);
    card.type = 'button';
    card.onclick = e => { e.stopPropagation(); card.remove(); const job = stageQueue.find(j => j.id === c.id); if (job) askStage(job); };
    document.querySelectorAll('.st-toast').forEach(n => n.remove());
    document.body.appendChild(card);
    setTimeout(() => card.remove(), 8000);
}

function paintBadge() {
    const badge = bell?.querySelector('span');
    if (!badge || AUTH_ROLE !== 'admin') return;
    badge.textContent = notifications.length + stageQueue.length;
    badge.classList.remove('hidden');
}
setInterval(paintBadge, 1000);

const _popStage = paintPop;
paintPop = function () {
    _popStage();
    if (stageQueue.length) [...pop.children].filter(n => n.textContent === 'Bildirim yok.').forEach(n => n.remove());
    pop.prepend(...stageQueue.map(job => {
        const c = customers.find(x => x.id === job.id);
        const row = make('button', 'st-row', `<b>💬 ${escapeHtml(c?.name || 'Müşteri')}</b><span>${escapeHtml(job.status)} · WhatsApp mesajı gönderilsin mi?</span>`);
        row.type = 'button';
        row.onclick = () => { pop.classList.add('hidden'); askStage(job); };
        return row;
    }));
};

// Diğer bildirimlerde yazıya dokununca müşterinin ekranı açılır
pop.addEventListener('click', e => {
    if (e.target.closest('button, select, input')) return;
    const row = [...pop.children].find(n => n.contains(e.target));
    const c = row && customers.find(x => row.textContent.includes(x.name));
    if (c) { pop.classList.add('hidden'); openCustomerDetail(c.id); }
});

async function askStage(job) {
    document.querySelector('.st-wrap')?.remove();
    const wrap = make('div', 'mp-wrap st-wrap', '');
    document.body.appendChild(wrap);
    const c = customers.find(x => x.id === job.id);
    let connected = false;
    try {
        await loadMessages();
        const r = await apiFetch('/api/wa/status');
        connected = r.ok && (await r.json()).state === 'bagli';
    } catch (_) {}
    const done = () => { stageQueue = stageQueue.filter(j => j !== job); saveJobs(); paintBadge(); wrap.remove(); };
    if (!c) return done();
    const key = STAGE_MESSAGES[job.status];
    wrap.innerHTML = `<div class="mp-card">
        <div class="mp-icon">💬</div>
        <h3>Müşteriye haber verelim mi?</h3>
        <p><b>${escapeHtml(c.name)}</b> → ${escapeHtml(job.status)}</p>
        <textarea class="fx-input" rows="6"></textarea>
        <p>${connected ? 'Mesaj arka planda gönderilir.' : 'WhatsApp bağlı değil: WhatsApp Web açılır, Gönder’e siz basarsınız.'}</p>
        <button type="button" class="mp-btn">Evet, gönder</button>
        <button type="button" class="mp-link st-no">Hayır, gönderme</button>
        <button type="button" class="mp-link st-later">Sonra karar vereyim</button>
    </div>`;
    const box = wrap.querySelector('textarea');
    box.value = applyWaVariables(drafts[key] || FALLBACK_TEXT[key], c);
    wrap.querySelector('.st-no').onclick = done;
    wrap.querySelector('.st-later').onclick = () => wrap.remove();
    wrap.querySelector('.mp-btn').onclick = () => {
        let phone = String(c.phone).replace(/\D/g, '');
        if (phone.startsWith('0')) phone = '9' + phone;
        else if (!phone.startsWith('90')) phone = '90' + phone;
        const url = `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(box.value)}`;
        if (connected) sendWa(url);
        else window.open(url, 'lenswa');
        done();
    };
}
// Panel açılır açılmaz mevcut aşamaları hatırla
if (AUTH_TOKEN && AUTH_ROLE === 'admin') setTimeout(() => loadStateFromBackend(), 1500);
