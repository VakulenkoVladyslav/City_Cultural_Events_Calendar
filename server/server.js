import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const JSON_TYPE = 'application/json; charset=utf-8';
const TEXT_TYPE = 'text/plain; charset=utf-8';
const HTML_TYPE = 'text/html; charset=utf-8';
const JS_TYPE = 'text/javascript; charset=utf-8';
const assets = new Map([
    ['/', ['../index.html', HTML_TYPE]],
    ['/index.html', ['../index.html', HTML_TYPE]],
    ['/css/style.css', ['../css/style.css', 'text/css; charset=utf-8']],
    ['/script.js', ['../script.js', JS_TYPE]],
    ['/assets/vendor/vue.global.js', ['../assets/vendor/vue.global.js', JS_TYPE]],
    ['/assets/vendor/VUE-LICENSE.txt', ['../assets/vendor/VUE-LICENSE.txt', TEXT_TYPE]]
]);

function send(response, status, contentType, body, headers = {}) {
    response.writeHead(status, {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        ...headers
    });
    response.end(body);
}

function json(response, status, body, headers) {
    send(response, status, JSON_TYPE, JSON.stringify(body), headers);
}

async function serveApi(method, pathname, response) {
    const isList = pathname === '/api/events';
    const match = /^\/api\/events\/([^/]+)$/.exec(pathname);
    if (!isList && !match) {
        json(response, 404, { error: 'API-ресурс не знайдено' });
        return;
    }
    if (method !== 'GET') {
        json(response, 405, { error: 'Метод не підтримується' }, { Allow: 'GET' });
        return;
    }

    let id;
    if (match) {
        try {
            id = decodeURIComponent(match[1]);
        } catch {
            json(response, 400, { error: 'Некоректне URL-кодування' });
            return;
        }
    }

    const events = JSON.parse(await readFile(new URL('./data/events.json', import.meta.url), 'utf8'));
    if (isList) {
        json(response, 200, events);
        return;
    }

    const event = events.find((item) => item.id === id);
    if (event) {
        json(response, 200, event);
    } else {
        json(response, 404, { error: 'Подію не знайдено' });
    }
}

export function createEventServer() {
    return createServer(async (request, response) => {
        let pathname;
        try {
            ({ pathname } = new URL(request.url, 'http://localhost'));
        } catch {
            json(response, 400, { error: 'Некоректний URL' });
            return;
        }

        try {
            if (pathname === '/api' || pathname.startsWith('/api/')) {
                await serveApi(request.method, pathname, response);
                return;
            }

            const asset = assets.get(pathname);
            if (!asset) {
                send(response, 404, TEXT_TYPE, 'Файл не знайдено');
                return;
            }
            if (request.method !== 'GET' && request.method !== 'HEAD') {
                send(response, 405, TEXT_TYPE, 'Метод не підтримується', { Allow: 'GET, HEAD' });
                return;
            }

            const [file, contentType] = asset;
            try {
                const body = await readFile(new URL(file, import.meta.url));
                send(response, 200, contentType, request.method === 'HEAD' ? undefined : body);
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    throw error;
                }
                send(response, 404, TEXT_TYPE, 'Файл не знайдено');
            }
        } catch (error) {
            console.error('Помилка сервера:', error);
            json(response, 500, { error: 'Внутрішня помилка сервера' });
        }
    });
}

if (import.meta.main) {
    const port = Number(process.env.PORT ?? 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        console.error('PORT має бути цілим числом від 1 до 65535.');
        process.exitCode = 1;
    } else {
        const server = createEventServer();
        server.on('error', (error) => {
            console.error(error.code === 'EADDRINUSE'
                ? `Порт ${port} уже зайнятий. Укажіть інший порт через PORT.`
                : `Не вдалося запустити сервер: ${error.message}`);
            process.exitCode = 1;
        });
        server.listen(port, 'localhost', () => {
            console.log(`Афіша доступна за адресою http://localhost:${port}/#/`);
        });
    }
}
