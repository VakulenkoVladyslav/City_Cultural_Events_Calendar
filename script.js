'use strict';
console.log('script.js підключено');

const events = [
    { title: 'Джазовий вечір у парку', category: 'Концерт' },
    { title: 'Виставка сучасного мистецтва', category: 'Виставка' },
    { title: 'Лялькова вистава «Зимова казка»', category: 'Театр' }
];

// Виводить події вибраної категорії та підраховує збіги.
function printEventsByCategory(events, selectedCategory) {
    let count = 0;

    console.log(`Категорія: ${selectedCategory}`);
    for (const event of events) {
        if (event.category === selectedCategory) {
            console.log(event.title);
            count += 1;
        }
    }

    console.log(`Знайдено подій: ${count}`);
    if (count === 0) {
        console.log('У цій категорії подій немає.');
    }
}

// Повертає тип культурної події за назвою категорії.
function classifyCategory(category) {
    if (category === 'Концерт') {
        return 'Музична подія';
    } else if (category === 'Виставка') {
        return 'Мистецька подія';
    } else if (category === 'Театр') {
        return 'Театральна подія';
    } else {
        return 'Інша культурна подія';
    }
}

// Залишає перші n символів і додає трикрапку, якщо текст довший за n.
const shorten = (text, n) =>
    text.length > n ? text.slice(0, n) + '…' : text;

const selectedCategory = 'Концерт';
const unknownCategory = 'Кіно';
const totalEvents = events.length;
const hasEvents = totalEvents > 0;

console.log(`Вибрана категорія: ${selectedCategory} (${typeof selectedCategory})`);
console.log(`Усього подій: ${totalEvents} (${typeof totalEvents})`);
console.log(`Є події: ${hasEvents} (${typeof hasEvents})`);

printEventsByCategory(events, selectedCategory);
printEventsByCategory(events, unknownCategory);

console.log('Класифікація подій:');
for (const event of events) {
    console.log(`${event.title} — ${classifyCategory(event.category)}`);
}
console.log(`${unknownCategory} — ${classifyCategory(unknownCategory)}`);

const longTitle = events[1].title;
const shortTitle = events[0].title;
const exactTitle = events[2].title;
const exactLimit = exactTitle.length;

console.log('Скорочення назв:');
console.log(`n = 8: ${shorten(longTitle, 8)}`);
console.log(`n = 40: ${shorten(shortTitle, 40)}`);
console.log(`n = ${exactLimit} (точна довжина): ${shorten(exactTitle, exactLimit)}`);
console.log(`n = 0: ${shorten(shortTitle, 0)}`);
