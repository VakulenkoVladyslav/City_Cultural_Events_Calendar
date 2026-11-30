'use strict';
console.log('script.js підключено');

const events = [
    {
        title: 'Джазовий вечір у парку',
        category: 'Концерт',
        description: 'Жива музика під відкритим небом для всієї родини.',
        datetime: '2026-12-12T18:00',
        dateLabel: '12 грудня 2026 року, 18:00',
        location: 'літня сцена міського парку.'
    },
    {
        title: 'Виставка сучасного мистецтва',
        category: 'Виставка',
        description: 'Експозиція робіт місцевих художників та скульпторів.',
        datetime: '2026-12-13T15:00',
        dateLabel: '13 грудня 2026 року, 15:00',
        location: 'виставкова зала міської галереї.'
    },
    {
        title: 'Лялькова вистава «Зимова казка»',
        category: 'Театр',
        description: 'Камерна вистава для дітей і дорослих про пригоди в засніженому місті.',
        datetime: '2026-12-19T16:00',
        dateLabel: '19 грудня 2026 року, 16:00',
        location: 'мала зала міського театру.'
    }
];

const eventsList = document.querySelector('#events-list');
const eventsCount = document.querySelector('#events-count');
const eventPlaceholder = document.querySelector('.event-placeholder');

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


// Створює картки для переданих подій і оновлює підсумок.
function renderEvents(eventsToRender) {
    for (const previousItem of eventsList.querySelectorAll('article.event-card, .events-empty')) {
        previousItem.remove();
    }

    for (const event of eventsToRender) {
        const card = document.createElement('article');
        card.classList.add('event-card');
        card.dataset.category = event.category;

        if (event.category === 'Концерт') {
            card.classList.add('event-card--concert');
        } else if (event.category === 'Виставка') {
            card.classList.add('event-card--exhibition');
        } else if (event.category === 'Театр') {
            card.classList.add('event-card--theater');
        }

        const category = document.createElement('p');
        category.classList.add('event-category');
        category.textContent = event.category;

        const title = document.createElement('h3');
        title.textContent = event.title;

        const description = document.createElement('p');
        description.textContent = event.description;

        const date = document.createElement('p');
        date.classList.add('event-date');
        date.textContent = 'Дата й час: ';
        const time = document.createElement('time');
        time.setAttribute('datetime', event.datetime);
        time.textContent = event.dateLabel;
        date.append(time);

        const location = document.createElement('p');
        location.classList.add('event-meta');
        location.textContent = `Місце: ${event.location}`;

        card.append(category, title, description, date, location);
        eventsList.append(card);
    }

    eventsCount.textContent = `Кількість подій: ${eventsToRender.length}`;
    if (eventsToRender.length === 0) {
        const emptyMessage = document.createElement('p');
        emptyMessage.classList.add('events-empty');
        emptyMessage.textContent = 'Немає подій для відображення.';
        eventsList.append(emptyMessage);
    }
}

eventPlaceholder.remove();
renderEvents(events);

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
