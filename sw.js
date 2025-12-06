const CACHE_NAME = 'recipes1000-v3.0';
const STATIC_CACHE = 'static-v3';
const DYNAMIC_CACHE = 'dynamic-v3';

// Файлы для предварительного кэширования
const STATIC_ASSETS = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './recipes-database.js',
    './manifest.json'
];

// Установка Service Worker
self.addEventListener('install', event => {
    console.log('[Recipes1000] Установка Service Worker');
    event.waitUntil(
        Promise.all([
            caches.open(STATIC_CACHE)
                .then(cache => cache.addAll(STATIC_ASSETS)),
            caches.open(CACHE_NAME)
                .then(cache => cache.addAll([
                    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
                    'https://img.icons8.com/color/96/000000/restaurant.png'
                ]))
        ])
        .then(() => {
            console.log('[Recipes1000] Ресурсы закэшированы');
            return self.skipWaiting();
        })
        .catch(error => {
            console.log('[Recipes1000] Ошибка кэширования:', error);
        })
    );
});

// Активация Service Worker
self.addEventListener('activate', event => {
    console.log('[Recipes1000] Активация Service Worker');
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME && 
                        cacheName !== STATIC_CACHE && 
                        cacheName !== DYNAMIC_CACHE) {
                        console.log('[Recipes1000] Удаление старого кэша:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        })
        .then(() => {
            console.log('[Recipes1000] Активация завершена');
            return self.clients.claim();
        })
    );
});

// Обработка fetch запросов
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);
    
    if (event.request.method !== 'GET') return;
    
    // Для статических файлов используем Cache First
    if (url.origin === location.origin || 
        url.origin === 'https://cdnjs.cloudflare.com' ||
        url.origin === 'https://img.icons8.com' ||
        url.origin.includes('unsplash.com')) {
        
        event.respondWith(
            caches.match(event.request)
                .then(response => {
                    if (response) {
                        return response;
                    }
                    
                    return fetch(event.request)
                        .then(networkResponse => {
                            if (networkResponse.ok && networkResponse.status === 200) {
                                const responseClone = networkResponse.clone();
                                caches.open(DYNAMIC_CACHE)
                                    .then(cache => {
                                        cache.put(event.request, responseClone);
                                    });
                            }
                            return networkResponse;
                        })
                        .catch(() => {
                            if (event.request.headers.get('accept').includes('text/html')) {
                                return caches.match('./index.html');
                            }
                            return new Response('Офлайн режим', {
                                status: 503,
                                statusText: 'Service Unavailable'
                            });
                        });
                })
        );
    }
});

// Push-уведомления
self.addEventListener('push', event => {
    const data = event.data ? event.data.json() : {};
    
    const options = {
        body: data.body || '🍳 Новый рецепт дня готов!',
        icon: 'https://img.icons8.com/color/96/000000/restaurant.png',
        badge: 'https://img.icons8.com/color/72/000000/restaurant.png',
        vibrate: [200, 100, 200],
        data: {
            url: data.url || './',
            timestamp: Date.now(),
            recipeId: data.recipeId
        },
        requireInteraction: true,
        actions: [
            {
                action: 'view',
                title: 'Посмотреть'
            },
            {
                action: 'close',
                title: 'Закрыть'
            }
        ]
    };
    
    event.waitUntil(
        self.registration.showNotification(data.title || '1000 Рецептов', options)
    );
});

// Обработка кликов по уведомлениям
self.addEventListener('notificationclick', event => {
    event.notification.close();
    
    if (event.action === 'close') {
        return;
    }
    
    const urlToOpen = event.notification.data.url || './';
    
    event.waitUntil(
        clients.matchAll({
            type: 'window',
            includeUncontrolled: true
        })
        .then(clientList => {
            for (const client of clientList) {
                if (client.url === urlToOpen && 'focus' in client) {
                    return client.focus();
                }
            }
            
            if (clients.openWindow) {
                return clients.openWindow(urlToOpen);
            }
        })
    );
});

// Фоновая синхронизация
self.addEventListener('sync', event => {
    if (event.tag === 'sync-favorites') {
        event.waitUntil(syncFavorites());
    }
});

async function syncFavorites() {
    console.log('[Recipes1000] Синхронизация избранного');
    // Здесь можно реализовать синхронизацию избранного с сервером
}