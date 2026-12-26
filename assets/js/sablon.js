// Ayarlar > WhatsApp: şablon adı değiştirme, yeni şablon ekleme ve silme
messages.forEach(m => m.base = m.label);
const nameBox = make('input', 'fx-input', '');
nameBox.placeholder = 'Şablonun adı';
const addBtn = make('button', 'lp-save', '');
const delBtn = make('button', 'lp-save tp-del', '');
addBtn.type = delBtn.type = 'button';
addBtn.textContent = '➕ Yeni şablon';
delBtn.textContent = '🗑️ Bu şablonu sil';
textBox.before(nameBox);
msgCard.querySelector('.lp-save').after(addBtn, delBtn);

const isCustom = k => k.startsWith('ozel_');
function syncCustom() {
    Object.keys(drafts).filter(k => isCustom(k) && !messages.some(m => m.keys[0] === k))
        .forEach(k => messages.push({ label: '', base: '✉️ Yeni şablon', keys: [k] }));
    messages.forEach(m => m.label = drafts['label:' + m.keys[0]] || m.base);
}

const _paintMessages = paintMessages;
paintMessages = function () {
    syncCustom();
    if (!messages[current]) current = 0;
    _paintMessages();
    nameBox.value = messages[current].label;
    delBtn.style.display = isCustom(messages[current].keys[0]) ? '' : 'none';
};
nameBox.oninput = () => {
    const m = messages[current];
    drafts['label:' + m.keys[0]] = nameBox.value;
    m.label = nameBox.value || m.base;
    msgCard.querySelector('.lp-list').children[current].textContent = m.label;
};

const _storeLocal = storeLocal;
storeLocal = function () {
    _storeLocal();
    const t = getWaTemplates();
    Object.keys(t).forEach(k => {
        if (isCustom(k) && !(k in drafts)) delete t[k];
        else if (drafts['label:' + k]) t[k] = { ...t[k], label: drafts['label:' + k] };
    });
    Object.keys(drafts).filter(isCustom).forEach(k => t[k] = { label: drafts['label:' + k] || 'Yeni şablon', text: drafts[k] });
    localStorage.setItem(WA_TEMPLATES_STORAGE_KEY, JSON.stringify(t));
};

addBtn.onclick = () => {
    const key = 'ozel_' + Date.now();
    drafts[key] = 'Merhaba {musteri}, ';
    drafts['label:' + key] = 'Yeni şablon';
    syncCustom();
    current = messages.findIndex(m => m.keys[0] === key);
    paintMessages();
    nameBox.select();
};
delBtn.onclick = () => {
    const key = messages[current].keys[0];
    if (!isCustom(key) || !confirm(`"${messages[current].label}" silinsin mi?`)) return;
    delete drafts[key];
    delete drafts['label:' + key];
    messages.splice(current, 1);
    current = 0;
    paintMessages();
    msgCard.querySelector('.lp-save').click();
};

// Gönderim penceresi her zaman sunucudaki güncel metni kullanır
const _openWa = openWaConfirmModal;
openWaConfirmModal = async function (...args) {
    for (let i = messages.length - 1; i >= 0; i--) if (isCustom(messages[i].keys[0])) messages.splice(i, 1);
    current = 0;
    await loadMessages().catch(() => {});
    _openWa(...args);
};
