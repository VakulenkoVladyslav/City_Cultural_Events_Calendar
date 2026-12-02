import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const source = await readFile(new URL('../script.js', import.meta.url), 'utf8');
const sandbox = createContext({ Vue: { createApp: () => ({ mount() {} }) } });
runInContext(source, sandbox);
const normalize = runInContext('normalizeCatalog', sandbox);
const validateSaved = runInContext('validateSavedItems', sandbox);
const marker = '<b>Перевірка</b>';
const event = {
    id: 'test',
    date: '2026-12-05',
    category: 'Концерт',
    description: marker,
    location: marker,
    metadata: 'зайві дані',
    showDetailsLink: false
};

test('каталог пропускає до Vue лише дозволені поля й зберігає текст', () => {
    const [item] = normalize([{ ...event, title: marker }]);
    assert.deepEqual({ ...item }, {
        id: 'test', date: '2026-12-05', category: 'Концерт', title: marker,
        description: marker, location: marker, dateLabel: '05.12.2026'
    });
    assert.throws(() => normalize([{ ...event, title: ['помилка'] }]), /Некоректна структура/);
    assert.throws(() => normalize([{ ...event, title: marker }, { ...event, title: marker }]), /Некоректна структура/);
});

test('зі сховища читаються лише поля збереженої картки', () => {
    const input = { ...event, name: marker };
    const [item] = validateSaved([input]);
    assert.deepEqual({ ...item }, {
        id: 'test', date: '2026-12-05', category: 'Концерт', name: marker,
        description: marker, location: marker
    });
    assert.equal(input.metadata, 'зайві дані');
    assert.throws(() => validateSaved([{ ...input, location: [] }]), /Некоректна структура/);
});
