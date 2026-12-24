// Paket içeriği: hazır paketlerde ve müşteriye özel olarak düzenlenir
const FEATURE_GROUPS = [
    ['Teslimat', ['Dijital Teslim']],
    ['Albüm', ['25x70 Albüm', '30x50 Albüm', '30x65 Albüm']],
    ['Poster', ['30x40 Poster', '50x70 Poster']],
    ['Kanvas', ['50x70 Kanvas', '70x100 Kanvas']],
    ['Klip & Çekim', ['Gün Boyu Klip', 'Gelin Alma Çekimi']],
    ['Ekipman', ['Jimmy Jib', 'Drone']],
    ['Çekim Türü', ['Fotoğraf', 'Video']]
];

function parseFeatures(v) {
    try { const f = typeof v === 'string' ? JSON.parse(v || '{}') : (v || {}); return { items: f.items || [], address: f.address || '', note: f.note || '' }; }
    catch (_) { return { items: [], address: '', note: '' }; }
}

const needsAddress = items => items.includes('Fotoğraf') || items.includes('Video');

function renderFeatureBox(el, value) {
    const f = parseFeatures(value);
    el.innerHTML = FEATURE_GROUPS.map(([title, items]) => `
        <div class="fx-group"><b>${title}</b><div>${items.map(i => `<label class="fx-chip"><input type="checkbox" value="${i}" ${f.items.includes(i) ? 'checked' : ''}><span>${i}</span></label>`).join('')}</div></div>`).join('')
        + `<textarea class="fx-address fx-input" rows="2" placeholder="Adres (gelin evi, salon...)">${escapeHtml(f.address)}</textarea>
        <textarea class="fx-note fx-input" rows="2" placeholder="Not">${escapeHtml(f.note)}</textarea>`;
    const sync = () => el.querySelector('.fx-address').classList.toggle('hidden', !needsAddress(readFeatureBox(el).items));
    el.onchange = sync;
    sync();
}

function readFeatureBox(el) {
    return {
        items: [...el.querySelectorAll('input:checked')].map(i => i.value),
        address: el.querySelector('.fx-address')?.value.trim() || '',
        note: el.querySelector('.fx-note')?.value.trim() || ''
    };
}

function featureBoxIn(form, id) {
    let el = document.getElementById(id);
    if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.className = 'fx-box';
        const submit = form.querySelector('button[type="submit"]') || form.lastElementChild;
        const row = submit.parentElement === form ? submit : submit.parentElement;
        form.insertBefore(el, row);
    }
    return el;
}

const _openNewEventModal = openNewEventModal;
openNewEventModal = function () {
    _openNewEventModal();
    const select = document.getElementById('evPackage');
    const box = featureBoxIn(select.closest('form'), 'evFeatures');
    ['evDrone', 'evJib'].forEach(id => document.getElementById(id)?.closest('label')?.classList.add('hidden'));
    renderFeatureBox(box, {});
    select.onchange = () => renderFeatureBox(box, packages.find(p => p.name === select.value)?.features);
};

async function saveCustomerFeatures(customerId) {
    const res = await apiFetch(`/api/customers/${customerId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ features: readFeatureBox(document.getElementById('cdFeatures')) })
    });
    if (!res.ok) return showToast('Paket kaydedilemedi.', 'alert-circle');
    await loadStateFromBackend();
    openCustomerDetail(customerId);
    showToast('Müşteri paketi güncellendi.', 'check-circle');
}

const _openCustomerDetail = openCustomerDetail;
openCustomerDetail = function (id) {
    _openCustomerDetail(id);
    const c = customers.find(x => x.id === id);
    if (!c) return;
    const wrap = document.createElement('div');
    wrap.className = 'fx-card';
    wrap.innerHTML = `<h4>Müşteriye Özel Paket</h4>
        <select class="fx-input"><option value="">Hazır paketten doldur...</option>${packages.map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}</select>
        <div id="cdFeatures" class="fx-box"></div>
        <button type="button" class="fx-save" onclick="saveCustomerFeatures(${c.id})">Paketi Kaydet</button>`;
    document.getElementById('customerDetailBody').appendChild(wrap);
    const box = wrap.querySelector('#cdFeatures');
    renderFeatureBox(box, c.features);
    wrap.querySelector('select').onchange = e => {
        const p = packages.find(x => String(x.id) === e.target.value);
        if (p) renderFeatureBox(box, p.features);
    };
};
