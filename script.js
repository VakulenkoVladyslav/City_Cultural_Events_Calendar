'use strict';
const API_URL = 'https://date.nager.at/api/v3/PublicHolidays/2026/UA';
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
const eventForm = document.querySelector('#add-event-form');
const titleInput = document.querySelector('#event-title');
const titleError = document.querySelector('#event-title-error');
const formStatus = document.querySelector('#event-form-status');
const eventFilters = document.querySelector('#event-filters');
const filterButtons = eventFilters.querySelectorAll('button[data-category]');
const holidayControls = document.querySelector('#holidays-controls');
const refreshHolidaysButton = document.querySelector('#refresh-holidays');
const holidaysLoading = document.querySelector('#holidays-loading');
const holidaysStatus = document.querySelector('#holidays-status');
const holidaysError = document.querySelector('#holidays-error');
let activeCategory = '';
let apiEvents = [];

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
        } else if (event.category === 'Свято') {
            card.classList.add('event-card--holiday');
        }

        const category = document.createElement('p');
        category.classList.add('event-category');
        category.textContent = event.category;

        const title = document.createElement('h3');
        title.textContent = event.title;

        card.append(category, title);
        if (event.englishName) {
            const englishName = document.createElement('p');
            englishName.classList.add('event-meta');
            const name = document.createElement('span');
            name.lang = 'en';
            name.textContent = event.englishName;
            englishName.append('Назва англійською: ', name);
            card.append(englishName);
        }
        if (event.description) {
            const description = document.createElement('p');
            description.textContent = event.description;
            card.append(description);
        }

        const date = document.createElement('p');
        date.classList.add('event-date');
        date.textContent = event.datetime.includes('T') ? 'Дата й час: ' : 'Дата: ';
        const time = document.createElement('time');
        time.setAttribute('datetime', event.datetime);
        time.textContent = event.dateLabel;
        date.append(time);

        card.append(date);
        if (event.location) {
            const location = document.createElement('p');
            location.classList.add('event-meta');
            location.textContent = `Місце: ${event.location}`;
            card.append(location);
        }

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

// Застосовує вибрану категорію до локальних і завантажених подій.
function renderFilteredEvents() {
    const allEvents = [...events, ...apiEvents];
    const visibleEvents = activeCategory
        ? allEvents.filter((event) => event.category === activeCategory)
        : allEvents;
    renderEvents(visibleEvents);
}

function formatEventDate(date) {
    const [year, month, day] = date.split('-');
    return `${day}.${month}.${year}`;
}

function showHolidayResult() {
    if (!apiEvents.length) {
        holidaysStatus.textContent = 'Для України за 2026 рік свят не знайдено.';
        return;
    }

    const hint = activeCategory && activeCategory !== 'Свято'
        ? ' Щоб їх побачити, виберіть «Свята» або «Усі».'
        : '';
    holidaysStatus.textContent = `Завантажено свят: ${apiEvents.length}.${hint}`;
}

// Завантажує свята з Nager.Date: https://date.nager.at/api/v3/PublicHolidays/2026/UA
async function loadHolidays() {
    if (refreshHolidaysButton.disabled) {
        return;
    }

    refreshHolidaysButton.disabled = true;
    holidayControls.setAttribute('aria-busy', 'true');
    holidaysError.textContent = '';
    holidaysStatus.textContent = '';
    holidaysLoading.textContent = 'Завантаження свят…';

    try {
        const response = await fetch(API_URL);
        if (!response.ok) {
            const error = new Error(`Nager.Date HTTP ${response.status}`);
            error.status = response.status;
            throw error;
        }

        const holidays = await response.json();
        if (!Array.isArray(holidays) || !holidays.every((holiday) =>
            holiday && typeof holiday.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(holiday.date) &&
            typeof holiday.localName === 'string' && holiday.localName.trim() &&
            typeof holiday.name === 'string' && holiday.name.trim()
        )) {
            throw new SyntaxError('Некоректна структура JSON від Nager.Date');
        }

        apiEvents = holidays.map(({ date, localName, name }) => ({
            title: localName,
            englishName: name,
            category: 'Свято',
            datetime: date,
            dateLabel: formatEventDate(date)
        }));
        renderFilteredEvents();
        showHolidayResult();
    } catch (error) {
        console.error('Помилка завантаження свят Nager.Date:', error);
        if (error.status === 404) {
            holidaysError.textContent = 'Дані про події не знайдено';
        } else if (error.status) {
            holidaysError.textContent = `Сервіс свят повернув помилку (HTTP ${error.status}). Спробуйте ще раз пізніше.`;
        } else if (error.name === 'SyntaxError') {
            holidaysError.textContent = 'Сервіс свят повернув дані в неочікуваному форматі.';
        } else {
            holidaysError.textContent = 'Не вдалося завантажити події. Перевірте з’єднання та спробуйте ще раз';
        }
    } finally {
        holidaysLoading.textContent = '';
        holidayControls.setAttribute('aria-busy', 'false');
        refreshHolidaysButton.disabled = false;
    }
}

// Синхронізує нативну помилку й підказку з назвою без крайніх пробілів.
function validateTitle() {
    const title = titleInput.value.trim();
    let message = '';
    if (!title) {
        message = 'Введіть назву події.';
    } else if (Array.from(title).length < 3) {
        message = 'Назва події має містити щонайменше 3 символи';
    }

    titleInput.setCustomValidity(message);
    titleError.textContent = message;
    if (message) {
        titleInput.setAttribute('aria-invalid', 'true');
    } else {
        titleInput.removeAttribute('aria-invalid');
    }
}

// Перевіряє назву під час редагування та при нативній помилці поля.
titleInput.addEventListener('input', validateTitle);
titleInput.addEventListener('invalid', validateTitle);

// Додає валідну подію й оновлює список без навігації.
eventForm.addEventListener('submit', (event) => {
    event.preventDefault();
    validateTitle();
    if (!eventForm.reportValidity()) {
        return;
    }

    const fields = new FormData(eventForm);
    const title = fields.get('title').trim();
    const category = fields.get('category');
    const datetime = fields.get('date');
    events.push({ title, category, datetime, dateLabel: formatEventDate(datetime) });
    renderFilteredEvents();
    eventForm.reset();
    titleInput.setCustomValidity('');
    titleInput.removeAttribute('aria-invalid');
    titleError.textContent = '';
    formStatus.textContent = activeCategory && category !== activeCategory
        ? 'Подію додано. Щоб побачити її, виберіть «Усі» або її категорію.'
        : 'Подію додано.';
});

// Обробляє натискання кнопок категорій через їхній спільний контейнер.
eventFilters.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-category]');
    if (!button || !eventFilters.contains(button)) {
        return;
    }

    activeCategory = button.dataset.category;
    for (const filterButton of filterButtons) {
        filterButton.setAttribute('aria-pressed', String(filterButton === button));
    }
    renderFilteredEvents();
    if (holidaysStatus.textContent) {
        showHolidayResult();
    }
});

eventPlaceholder.remove();
renderFilteredEvents();
refreshHolidaysButton.addEventListener('click', loadHolidays);
loadHolidays();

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
