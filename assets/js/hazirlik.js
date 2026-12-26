// Fotoğraf hazırlığı: yönetici yüzdeyi görür, hazır olunca galeri açılır
const watching = new Set();
function prepBar(text) {
    let el = document.getElementById('prepBar');
    if (!text) return el?.remove();
    if (!el) { el = make('div', 'prep-bar'); el.id = 'prepBar'; document.body.appendChild(el); }
    el.textContent = text;
}
async function watchPreparing(id) {
    if (watching.has(id)) return;
    watching.add(id);
    for (;;) {
        const res = await apiFetch(`/api/customers/${id}/prepare-status`).catch(() => null);
        if (!AUTH_TOKEN || (res && !res.ok)) break;
        const d = res && await res.json();
        const name = customers.find(c => c.id === id)?.name || 'Müşteri';
        if (d?.ready) {
            await loadStateFromBackend();
            if (AUTH_ROLE === 'admin') { renderCustomersTable(); showToast(`${name}: fotoğraflar hazır, müşteriye açıldı.`, 'check-circle'); }
            else { openClientGallery(); }
            break;
        }
        if (d) prepBar(AUTH_ROLE === 'admin' ? `⏳ ${name}: fotoğraflar hazırlanıyor %${d.percent}` : `⏳ Fotoğraflarınız hazırlanıyor %${d.percent}`);
        await new Promise(r => setTimeout(r, 3000));
    }
    prepBar('');
    watching.delete(id);
}

// Müşterinin telefonu küçük fotoğrafları arkada önden indirir; kaydırınca beklemez
const fetched = new Set();
let loading = 0;
function preloadNext() {
    if (document.hidden || navigator.connection?.saveData) return;
    for (const p of activeCustomerPhotos) {
        if (loading >= 3) return;
        if (fetched.has(p.url)) continue;
        fetched.add(p.url);
        loading++;
        const img = new Image();
        img.onload = img.onerror = () => { loading--; preloadNext(); };
        img.src = p.url;
    }
}
setInterval(() => {
    if (!AUTH_TOKEN) return;
    if (AUTH_ROLE === 'admin') customers.filter(c => c.preparing).forEach(c => watchPreparing(c.id));
    else if (getClient()?.preparing) watchPreparing(currentCustomerId);
    else preloadNext();
}, 2500);
