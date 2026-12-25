// Albüm durumu çizgisi
const ALBUM_STEPS = [
    ['Çekim', 'Rezervasyon yapıldı', 'Rezervasyon alındı', 'Çekim yapıldı'], ['Fotoğraflar', 'Fotoğraflar yüklendi', 'Müşteri seçim yapıyor'],
    ['Seçim', 'Seçim tamamlandı'], ['Tasarım', 'Düzenleme yapılıyor', 'Tasarım onay bekliyor', 'Tasarım onaylandı'], ['Baskı', 'Baskıda'],
    ['Hazır', 'Teslimata hazır'], ['Teslim', 'Teslim edildi']
];
const stepOf = status => Math.max(0, ALBUM_STEPS.findIndex(s => s.slice(1).includes(status)));

function albumLine(status, clickable) {
    const now = stepOf(status);
    return `<div class="al-line">${ALBUM_STEPS.map((s, i) => `<button type="button" data-step="${i}" ${clickable ? '' : 'disabled'} class="${i < now ? 'done' : i === now ? 'now' : ''}"><i>${i < now ? '✓' : i + 1}</i><span>${s[0]}</span></button>`).join('')}</div>`;
}

const _syncStage = syncClientStageVisibility;
syncClientStageVisibility = function () {
    _syncStage();
    const c = getClient();
    if (!c) return;
    ['clientWelcomeScreen', 'clientSubmittedScreen'].forEach(id => {
        const screen = document.getElementById(id), card = screen.querySelector('.lw-card');
        let box = screen.querySelector('.al-box');
        if (!box) { box = document.createElement('div'); box.className = 'al-box'; card.after(box); }
        const html = '<b>Albümünüz nerede?</b>' + albumLine(c.status, false);
        if (box.innerHTML !== html) box.innerHTML = html;
    });
};

const _detail = openCustomerDetail;
openCustomerDetail = function (id) {
    _detail(id);
    const c = customers.find(x => x.id === id);
    if (!c) return;
    const box = document.createElement('div');
    box.className = 'al-box al-admin';
    box.innerHTML = '<b>Albüm durumu (değiştirmek için adıma basın)</b>' + albumLine(c.status, true);
    box.onclick = async e => {
        const b = e.target.closest('[data-step]');
        if (!b) return;
        const status = ALBUM_STEPS[b.dataset.step][1];
        if (!confirm(`Aşama "${status}" yapılsın mı?`)) return;
        const res = await apiFetch(`/api/customers/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
        if (!res.ok) return showToast('Aşama değiştirilemedi.', 'alert-circle');
        await loadStateFromBackend();
        openCustomerDetail(id);
    };
    document.getElementById('customerDetailBody').prepend(box);
};

// Özeti Instagram hikâyesi (9:16 video) olarak indirme
async function makeStoryVideo(slides) {
    const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
    const canvas = document.createElement('canvas');
    canvas.width = 720; canvas.height = 1280;
    if (!type || !canvas.captureStream) return showToast('Bu telefon video oluşturmayı desteklemiyor.', 'alert-circle');
    const wrap = document.createElement('div');
    wrap.className = 'sv-wrap';
    wrap.innerHTML = '<div class="sv-box"><p>Hikâyeniz hazırlanıyor… yaklaşık 20 saniye, ekranı kapatmayın.</p></div>';
    document.body.appendChild(wrap);
    const box = wrap.firstChild;
    box.prepend(canvas);
    try {
        const list = [...slides.filter(s => s.img).slice(0, 8), { outro: true }];
        const images = await Promise.all(list.map(async s => {
            if (!s.img) return null;
            const blob = await (await fetch(s.img)).blob();
            return createImageBitmap(blob);
        }));
        const ctx = canvas.getContext('2d'), chunks = [];
        const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 5e6 });
        rec.ondataavailable = e => e.data.size && chunks.push(e.data);
        const text = (t, y, font) => { ctx.font = font; ctx.fillText(t || '', 360, y, 660); };
        const draw = (i, k) => {
            const s = list[i], img = images[i];
            ctx.globalAlpha = 1; ctx.fillStyle = '#0f1e46'; ctx.fillRect(0, 0, 720, 1280);
            ctx.textAlign = 'center';
            if (img) {
                ctx.globalAlpha = Math.min(1, k * 5);
                const z = Math.max(720 / img.width, 1280 / img.height) * (1.08 - 0.08 * k);
                ctx.drawImage(img, (720 - img.width * z) / 2, (1280 - img.height * z) / 2, img.width * z, img.height * z);
                const g = ctx.createLinearGradient(0, 750, 0, 1280);
                g.addColorStop(0, 'transparent'); g.addColorStop(1, 'rgba(0,0,0,.8)');
                ctx.fillStyle = g; ctx.fillRect(0, 750, 720, 530);
                ctx.fillStyle = '#fff';
                text(s.top, 1040, 'bold 30px sans-serif');
                text(s.big || s.sub, 1110, 'bold 52px serif');
                if (s.big) text(s.sub, 1165, '30px serif');
                ctx.globalAlpha = 0.8; text('LENS FOTOĞRAFÇILIK', 70, '24px serif');
            } else {
                ctx.fillStyle = '#fff';
                text('L E N S', 620, '100px serif');
                text('FOTOĞRAFÇILIK', 690, '34px serif');
            }
        };
        const done = new Promise(r => rec.onstop = r);
        draw(0, 0);
        rec.start();
        const start = performance.now(), per = 2500;
        await new Promise(resolve => {
            const frame = now => {
                const t = Math.max(0, now - start), i = Math.floor(t / per);
                if (i >= list.length || !wrap.isConnected) return resolve();
                draw(i, (t % per) / per);
                requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
        });
        rec.stop();
        await done;
        const ext = type.includes('mp4') ? 'mp4' : 'webm';
        const file = new File(chunks, `lens-hikaye.${ext}`, { type: type.split(';')[0] });
        const url = URL.createObjectURL(file);
        box.innerHTML = `<video src="${url}" controls playsinline muted autoplay loop></video>
            <button type="button" class="sv-btn">Kaydet / Paylaş</button><button type="button" class="sv-close">Kapat</button>`;
        box.querySelector('.sv-btn').onclick = async () => {
            if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
            const a = document.createElement('a');
            a.href = url; a.download = file.name; a.click();
        };
        box.querySelector('.sv-close').onclick = () => { URL.revokeObjectURL(url); wrap.remove(); };
    } catch (e) {
        console.error(e);
        wrap.remove();
        showToast('Video oluşturulamadı.', 'alert-circle');
    }
}

const _showStory = showStory;
showStory = function (i) {
    _showStory(i);
    const card = document.querySelector('#storyOverlay .story-card');
    if (!card) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'story-save'; b.textContent = '⬇ Hikâyeyi indir';
    b.onclick = e => { e.stopPropagation(); const slides = storySlides; closeStory(); makeStoryVideo(slides); };
    card.appendChild(b);
};
