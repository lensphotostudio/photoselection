// Telefon görünümü (iPhone 16 Pro: 402×874)
if (navigator.standalone) {
    setInterval(() => {
        const keep = Object.fromEntries(['lens_token', 'lens_role'].map(k => [k, sessionStorage.getItem(k)]).filter(([, v]) => v));
        localStorage.setItem('lens_keep', JSON.stringify(keep));
    }, 1000);
}
const dock = make('nav', 'm-dock');
[['dashboard', '🏠', 'Bugün'], ['customers', '👥', 'Müşteriler'], ['calendar', '📅', 'Takvim'], ['bell', '🔔', 'Bildirim'], ['menu', '☰', 'Menü']].forEach(([key, icon, label]) => {
    const b = make('button', '', `<i>${icon}</i>${label}<em></em>`);
    b.type = 'button';
    b.dataset.go = key;
    b.onclick = e => {
        e.stopPropagation();
        if (key === 'menu') return toggleSidebar(true);
        if (key === 'bell') { paintPop(); return pop.classList.toggle('hidden'); }
        pop.classList.add('hidden');
        setAdminSection(key);
        window.scrollTo(0, 0);
        markDock();
    };
    dock.appendChild(b);
});
$id('adminApp').appendChild(dock);
function markDock() {
    dock.querySelectorAll('button').forEach(b => {
        const section = $id('sec-' + b.dataset.go);
        b.classList.toggle('on', Boolean(section && !section.classList.contains('hidden')));
    });
    dock.querySelector('[data-go="bell"] em').textContent = notifications.length || '';
}
setInterval(markDock, 800);

// Özet açılır açılmaz hikâye görselleri arkada hazırlansın
const preloaded = new Set();
const _summaryFast = renderClientSummaryTab;
renderClientSummaryTab = function () {
    _summaryFast();
    const c = getClient();
    if (!c) return;
    activeCustomerPhotos.filter(p => (c.selected || []).includes(p.code) && p.portrait !== 0).slice(0, 10).forEach(p => {
        const url = sharpUrl(p);
        if (preloaded.has(url)) return;
        preloaded.add(url);
        new Image().src = url;
    });
    document.querySelector('.story-hero img')?.setAttribute('fetchpriority', 'high');
};
