import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/react';

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#FFBC13',
    },
    defaults: {
        prefetch: {
            // Fresh for 30s, then shown instantly while a background request refreshes it for up to 10 minutes...
            cacheFor: ['30s', '10m'],
            hoverDelay: 50,
        },
    },
});

if (typeof window !== 'undefined') {
    router.on('finish', (event) => {
        const { visit } = event.detail;
        if (visit.method !== 'get' && visit.completed) {
            router.flushAll();
        }
    });

    // Page code is split per page, so warm every chunk once the first page is idle; a prefetched click then needs no extra download...
    window.addEventListener('load', () => {
        const preload = () => {
            for (const load of Object.values(import.meta.glob('./pages/**/*.tsx'))) {
                void load();
            }
        };
        if ('requestIdleCallback' in window) {
            window.requestIdleCallback(preload, { timeout: 3000 });
        } else {
            setTimeout(preload, 1500);
        }
    });
}

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
