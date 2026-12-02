import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createEventServer } from './server.js';

const server = createEventServer();
let origin;

test.before(async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => new Promise((resolve) => server.close(resolve)));

async function expectJson(path, status, options) {
    const response = await fetch(origin + path, options);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    return { response, body: await response.json() };
}

test('повертає каталог і шукає точний, одноразово декодований ID', async () => {
    const { body: events } = await expectJson('/api/events', 200);
    assert.ok(Array.isArray(events) && events.length >= 5 && events.length <= 10);
    assert.equal(new Set(events.map((event) => event.id)).size, events.length);
    for (const event of events) {
        for (const field of ['id', 'title', 'category', 'date', 'description', 'location']) {
            assert.equal(typeof event[field], 'string');
            assert.ok(event[field].trim());
        }
        const date = new Date(event.date + 'T00:00:00Z');
        assert.equal(date.toISOString().slice(0, 10), event.date);
        const { body } = await expectJson('/api/events/' + encodeURIComponent(event.id), 200);
        assert.deepEqual(body, event);
    }
    const special = events.find((event) => event.id.includes('/'));
    assert.ok(special);
    await expectJson('/api/events/' + encodeURIComponent(encodeURIComponent(special.id)), 404);
});

test('розрізняє 400, 404 і 405', async () => {
    assert.deepEqual((await expectJson('/api/events/unknown', 404)).body, { error: 'Подію не знайдено' });
    await expectJson('/api/unknown', 404);
    await expectJson('/api/events/extra/segment', 404);
    await expectJson('/api/events/%E0%A4%A', 400);
    for (const path of ['/api/events', '/api/events/initial-jazz']) {
        const { response } = await expectJson(path, 405, { method: 'POST' });
        assert.equal(response.headers.get('allow'), 'GET');
    }
});

test('роздає лише дозволені клієнтські ресурси з правильними MIME-типами', async () => {
    const types = {
        '/': 'text/html',
        '/index.html': 'text/html',
        '/css/style.css': 'text/css',
        '/script.js': 'text/javascript',
        '/assets/vendor/vue.global.js': 'text/javascript',
        '/assets/vendor/VUE-LICENSE.txt': 'text/plain'
    };
    for (const [path, type] of Object.entries(types)) {
        const response = await fetch(origin + path);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), type + '; charset=utf-8');
        assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
        assert.ok((await response.text()).length > 0);
    }
    for (const path of ['/missing.js', '/.git/config', '/server/server.js', '/server/data/events.json',
        '/.gitignore', '/README.md', '/assets/vendor/%2e%2e%2f%2e%2e%2fserver%2fserver.js']) {
        const response = await fetch(origin + path);
        assert.equal(response.status, 404, path);
        await response.text();
    }
});
