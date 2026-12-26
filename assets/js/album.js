// Albüm durumu çizgisi
// Aşamalar ve renkleri (albüm çizgisi ve ana ekran aynı listeyi kullanır)
const STAGE_COLORS = ['#64748b', '#4f46e5', '#2563eb', '#059669', '#7c3aed', '#ea580c', '#0d9488', '#db2777', '#d97706', '#16a34a'];
const ALBUM_STEPS = WORKFLOW_STAGES.map((s, i) => [s, STAGE_COLORS[i]]);
const STAGE_ALIASES = { 'Rezervasyon alındı': 'Rezervasyon yapıldı', 'Müşteri seçim yapıyor': 'Fotoğraflar yüklendi' };
const stepOf = status => Math.max(0, WORKFLOW_STAGES.indexOf(STAGE_ALIASES[status] || status));

function albumLine(status, clickable) {
    const now = stepOf(status);
    return `<div class="al-line al-color">${ALBUM_STEPS.map(([name, color], i) => `<button type="button" style="--s:${color}" data-step="${i}" ${clickable ? '' : 'disabled'} class="${i < now ? 'done' : i === now ? 'now' : ''}"><i>${i < now ? '✓' : i + 1}</i><span>${name}</span></button>`).join('')}</div>`;
}

// Müşterinin gördüğü sade görünüm: şu anki aşama, ince çizgi ve istenirse tüm liste
const CLIENT_TEXT = [
    ['Rezervasyonunuz alındı', 'Güzel gününüzü sabırsızlıkla bekliyoruz.'],
    ['Çekiminiz tamamlandı', 'Fotoğraflarınızı hazırlıyoruz.'],
    ['Fotoğraflarınız yüklendi', 'Favorilerinizi dilediğiniz gibi seçebilirsiniz.'],
    ['Seçiminiz bize ulaştı', 'Teşekkür ederiz, sıra bizde.'],
    ['Albümünüz düzenleniyor', 'Her kareye özenle dokunuyoruz.'],
    ['Tasarım onayınızı bekliyor', 'Albümünüze göz atıp onaylayabilirsiniz.'],
    ['Tasarım onaylandı', 'Albümünüz baskıya hazırlanıyor.'],
    ['Albümünüz baskıda', 'Anılarınız sayfalara dönüşüyor.'],
    ['Albümünüz hazır', 'Dilediğiniz zaman teslim alabilirsiniz.'],
    ['Teslim edildi', 'Mutluluğunuz daim olsun.']
];

function clientAlbum(status) {
    const now = stepOf(status), total = CLIENT_TEXT.length;
    const state = i => i < now || now === total - 1 ? 'done' : i === now ? 'now' : '';
    return `<small>Albümünüzün yolculuğu</small><h4>${CLIENT_TEXT[now][0]}</h4><p>${CLIENT_TEXT[now][1]}</p>
        <div class="al-bar">${CLIENT_TEXT.map((_, i) => `<i class="${state(i)}"></i>`).join('')}</div>
        <details><summary>Tüm aşamalar · ${now + 1}/${total}</summary><ol>${CLIENT_TEXT.map(([title], i) => `<li class="${state(i)}">${title}</li>`).join('')}</ol></details>`;
}

const _syncStage = syncClientStageVisibility;
syncClientStageVisibility = function () {
    _syncStage();
    const c = getClient();
    if (!c) return;
    ['clientWelcomeScreen', 'clientSubmittedScreen'].forEach(id => {
        const screen = document.getElementById(id), card = screen.querySelector('.lw-card');
        let box = screen.querySelector('.al-box');
        if (!box) { box = document.createElement('div'); box.className = 'al-box al-soft'; card.after(box); }
        // Yalnızca aşama değişince yeniden çizilir; açılan liste kapanmasın
        if (box.dataset.status !== c.status) { box.dataset.status = c.status; box.innerHTML = clientAlbum(c.status); }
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
        const status = ALBUM_STEPS[b.dataset.step][0];
        if (!confirm(`Aşama "${status}" yapılsın mı?`)) return;
        const res = await apiFetch(`/api/customers/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
        if (!res.ok) return showToast('Aşama değiştirilemedi.', 'alert-circle');
        await loadStateFromBackend();
        openCustomerDetail(id);
    };
    document.getElementById('customerDetailBody').prepend(box);
};

// Özeti Instagram hikâyesi (9:16 video) olarak indirme
async function storyTrack(ac, song) {
    // Videoya eklenecek ses: çalan şarkı / muzik klasörü, yoksa kısa melodi
    const out = ac.createMediaStreamDestination();
    for (const url of [song, ...[1, 2, 3, 4, 5].map(n => `./assets/muzik/${n}.mp3`)].filter(Boolean)) {
        try {
            const res = await fetch(url);
            if (!res.ok) continue;
            const source = ac.createBufferSource();
            source.buffer = await ac.decodeAudioData(await res.arrayBuffer());
            source.loop = true;
            source.connect(out);
            return { stream: out.stream, start: () => source.start() };
        } catch (e) { /* sıradakini dene */ }
    }
    const start = () => [261.6, 329.6, 392, 523.3, 220, 261.6, 329.6, 440, 174.6, 220, 261.6, 349.2, 196, 246.9, 293.7, 392]
        .flatMap(f => [f, f * 2]).forEach((f, i) => {
            const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.7;
            o.type = 'triangle';
            o.frequency.value = f;
            g.gain.setValueAtTime(0.12, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
            o.connect(g).connect(out);
            o.start(t);
            o.stop(t + 1.5);
        });
    return { stream: out.stream, start };
}

async function makeStoryVideo(slides, song) {
    // iPhone için ses bağlamı dokunma anında açılmalı
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ac = Ctx ? new Ctx() : null;
    ac?.resume();
    const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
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
        const stream = canvas.captureStream(30);
        const track = ac && await storyTrack(ac, song);
        if (track) stream.addTrack(track.stream.getAudioTracks()[0]);
        const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5e6, audioBitsPerSecond: 128000 });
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
        track?.start();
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
        ac?.close();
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
    b.onclick = e => { e.stopPropagation(); const slides = storySlides, song = storyAudio?.currentSrc; closeStory(); makeStoryVideo(slides, song); };
    card.appendChild(b);
};
