// Seçimler sırayla kaydedilir; kaydedilemezse müşteri haberdar edilir
let saveQueue = Promise.resolve();
saveSelectionToBackend = function (finalize = false) {
    saveQueue = saveQueue.catch(() => {}).then(async () => {
        const c = getClient();
        if (!c || isGuestMode) return;
        const names = activeCustomerPhotos.filter(p => (c.selected || []).includes(p.code)).map(p => p.filename);
        const res = await apiFetch(`/api/customers/${c.id}/selection`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ selected_filenames: names, cover_code: c.coverCode || '', canvas_code: c.canvasCode || '', poster_code: c.posterCode || '', notes: c.notes || [], finalize })
        });
        if (!res.ok) {
            const d = await res.json().catch(() => ({}));
            showToast('Seçim KAYDEDİLEMEDİ: ' + (d.detail || res.status), 'alert-circle');
            await loadStateFromBackend();
            return renderClientGallery();
        }
        const d = await res.json();
        if (d.lock_timer_end) c.lockTimerEnd = d.lock_timer_end;
        if (finalize) {
            showToast('Seçiminiz tamamlandı! 15 dakikalık düzenleme süresi başladı.', 'check-circle');
            startLockCountdown(c.lockTimerEnd);
        }
    });
    return saveQueue;
};

// Kapak / kanvas seçilmediyse gönderimden önce uyar
function missingPicks(c) {
    const list = [];
    if (!c.coverCode) list.push(['cover', '📖 Albüm kapağı']);
    if (c.canvas && c.canvas !== 'Yok' && !c.canvasCode) list.push(['canvas', '🖼️ Kanvas tablo']);
    if (c.poster && c.poster !== 'Yok' && !c.posterCode) list.push(['poster', '🪧 Poster']);
    return list;
}
const pickCode = (c, kind) => ({ cover: c.coverCode, canvas: c.canvasCode, poster: c.posterCode })[kind];

function showMissingPicks(send) {
    const c = getClient();
    const wanted = missingPicks(c);
    const picked = activeCustomerPhotos.filter(p => (c.selected || []).includes(p.code));
    const photos = (picked.length ? picked : activeCustomerPhotos).slice(0, 60);
    const wrap = document.createElement('div');
    wrap.className = 'mp-wrap';
    document.body.appendChild(wrap);
    const draw = () => {
        const left = missingPicks(c).length;
        const hak = Math.max(0, c.quota - (c.selected || []).length);
        const scroll = [...wrap.querySelectorAll('.mp-row')].map(r => r.scrollLeft);
        wrap.innerHTML = `<div class="mp-card">
            <div class="mp-icon">${left ? '💍' : hak ? '💙' : '🎉'}</div>
            <h3>${left ? 'Küçük bir hatırlatma' : hak ? 'Göndermeden önce' : 'Harika, hepsi tamam!'}</h3>
            <p>${left ? 'Aşağıdan fotoğrafa dokunarak kolayca seçebilirsiniz.' : hak ? 'Dilerseniz birkaç güzel anı daha ekleyebilirsiniz.' : 'Artık seçiminizi gönderebilirsiniz.'}</p>
            ${hak ? `<div class="mp-hak"><b>${hak}</b><span>fotoğraf seçme hakkınız daha var<small>${(c.selected || []).length} / ${c.quota} seçildi</small></span></div>` : ''}<p></p>
            ${wanted.map(([kind, title]) => {
                const code = pickCode(c, kind);
                return `<div class="mp-head"><b>${title}</b><em class="${code ? 'ok' : ''}">${code ? '✓ Seçildi' : 'Seçilmedi'}</em></div>
                <div class="mp-row">${photos.map(p => `<button type="button" data-kind="${kind}" data-code="${escapeHtml(p.code)}" class="${p.code === code ? 'on' : ''}"><img loading="lazy" src="${p.url}" alt=""></button>`).join('')}</div>`;
            }).join('')}
            <button type="button" data-act="send" class="mp-btn" ${left ? 'disabled' : ''}>${left ? 'Göndermek için önce seçin' : 'Seçimimi Gönder'}</button>
            ${hak ? '<button type="button" data-act="back" class="mp-btn mp-ghost">Fotoğraf seçmeye devam et</button>' : ''}
            <button type="button" data-act="back" class="mp-link">Galeriye dön</button>
        </div>`;
        wrap.querySelectorAll('.mp-row').forEach((r, i) => r.scrollLeft = scroll[i] || 0);
    };
    wrap.onclick = async e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.kind) { await toggleCoverOrCanvas(b.dataset.code, b.dataset.kind); return draw(); }
        wrap.remove();
        if (b.dataset.act === 'send' && !missingPicks(c).length) send();
    };
    draw();
}

const _secimGonder = completeClientSelection;
completeClientSelection = function () {
    const c = getClient();
    if (c && !isGuestMode && !isClientSelectionLocked(c) && (missingPicks(c).length || c.quota > (c.selected || []).length)) return showMissingPicks(_secimGonder);
    return _secimGonder();
};
