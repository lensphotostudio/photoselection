// Giriş, karşılama ve "gönderildi" ekranları telefona kaydırmadan sığar
function fitScreens() {
    const phone = window.innerWidth <= 640;
    ['clientWelcomeScreen', 'clientSubmittedScreen', 'loginScreen'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const parts = [...el.children].filter(n => !n.classList.contains('lw-hero') && getComputedStyle(n).position !== 'absolute');
        parts.forEach(n => n.style.zoom = '');
        if (!phone || !el.offsetParent && getComputedStyle(el).position !== 'fixed' || el.classList.contains('hidden')) return;
        // Sığmıyorsa içeriği adım adım küçült (en fazla %70'e kadar)
        const overflows = () => id === 'loginScreen' ? el.scrollHeight > window.innerHeight + 1 : el.scrollHeight > el.clientHeight + 1;
        for (let z = 0.96; z >= 0.7 && overflows(); z -= 0.04) parts.forEach(n => n.style.zoom = z);
    });
}
let fitTimer;
const queueFit = () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => { if (!/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) fitScreens(); }, 80); };
window.addEventListener('resize', queueFit);
window.addEventListener('load', queueFit);
new MutationObserver(queueFit).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
