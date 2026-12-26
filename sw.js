self.addEventListener('push', e => {
    const d = e.data ? e.data.json() : {};
    e.waitUntil(self.registration.showNotification(d.title || 'Lens Fotoğrafçılık', { body: d.body || '', icon: 'assets/ikon-512.png', data: d.url }));
});
self.addEventListener('notificationclick', e => {
    e.notification.close();
    e.waitUntil(clients.openWindow(e.notification.data || './'));
});
