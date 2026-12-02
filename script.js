'use strict';
// Vue 3 обрано через можливість декларативного рендеру та computed без збірки.
const API_URL = '/api/events';
const DAY_MS = 86400000;
const APPROACH_DAYS = 30;
const SITE_TITLE = 'Афіша подій міста';
const routes = [
    { pattern: /^\/$/, view: () => ({ view: 'home', title: 'Події' }) },
    { pattern: /^\/events\/[^/]+$/, view: (id) => ({ view: 'details', title: 'Деталі події', id }) },
    { pattern: /^\/saved$/, view: () => ({ view: 'saved', title: 'Обрані події' }) }
];

function matchRoute(path) {
    const [, , encodedId] = path.split('/');
    for (const { pattern, view } of routes) {
        if (pattern.test(path)) {
            try {
                return view(encodedId === undefined ? undefined : decodeURIComponent(encodedId));
            } catch (error) {
                if (!(error instanceof URIError)) {
                    throw error;
                }
                break;
            }
        }
    }
    return { view: 'not-found', title: 'Сторінку не знайдено' };
}

function navigate(path) {
    if (location.hash !== '#' + path) {
        location.hash = path;
    }
}

const initialEvents = [
    {
        id: 'initial-jazz',
        title: 'Джазовий вечір у парку',
        date: '2026-12-12',
        category: 'Концерт',
        description: 'Жива музика під відкритим небом для всієї родини.',
        datetime: '2026-12-12T18:00',
        dateLabel: '12 грудня 2026 року, 18:00',
        location: 'літня сцена міського парку.'
    },
    {
        id: 'initial-art',
        title: 'Виставка сучасного мистецтва',
        date: '2026-12-13',
        category: 'Виставка',
        description: 'Експозиція робіт місцевих художників та скульпторів.',
        datetime: '2026-12-13T15:00',
        dateLabel: '13 грудня 2026 року, 15:00',
        location: 'виставкова зала міської галереї.'
    },
    {
        id: 'initial-puppet',
        title: 'Лялькова вистава «Зимова казка»',
        date: '2026-12-19',
        category: 'Театр',
        description: 'Камерна вистава для дітей і дорослих про пригоди в засніженому місті.',
        datetime: '2026-12-19T16:00',
        dateLabel: '19 грудня 2026 року, 16:00',
        location: 'мала зала міського театру.'
    }
];

function localCalendarDate(now = new Date()) {
    const year = String(now.getFullYear()).padStart(4, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Будує UTC-опору з календарних компонентів і відхиляє неіснуючі дати.
function calendarTimestamp(date) {
    if (!/^\d{4,}-\d{2}-\d{2}$/.test(date)) {
        return NaN;
    }
    const [year, month, day] = date.split('-').map(Number);
    const utc = new Date(0);
    utc.setUTCFullYear(year, month - 1, day);
    if (year < 1 || utc.getUTCFullYear() !== year ||
        utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
        return NaN;
    }
    return utc.getTime();
}

function formatEventDate(date) {
    const [year, month, day] = date.split('-');
    return `${day}.${month}.${year}`;
}

const SAVED_EVENTS_KEY = 'city-events:savedEvents:v1';
const MIGRATED_KEY = 'city-events:savedEvents:migrated:v1';
const SAVED_STORE = 'savedEvents';
const CARD_OPTIONAL_FIELDS = ['datetime', 'dateLabel', 'englishName', 'description'];
const SAVED_OPTIONAL_FIELDS = ['category', ...CARD_OPTIONAL_FIELDS];
let dbConnection;

// Створює звичайний об’єкт зі знімком даних картки.
function toSavedItem(event) {
    const item = { id: event.id, date: event.date, name: event.title, location: event.location || '' };
    for (const field of SAVED_OPTIONAL_FIELDS) {
        if (typeof event[field] === 'string') {
            item[field] = event[field];
        }
    }
    return item;
}

// Перевіряє записи та унікальність їхніх ключів перед показом.
function validateSavedItems(items) {
    const ids = new Set();
    if (!Array.isArray(items) || !items.every((item) => {
        if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id) ||
            typeof item.date !== 'string' || !Number.isFinite(calendarTimestamp(item.date)) ||
            typeof item.name !== 'string' || !item.name.trim() || typeof item.location !== 'string' ||
            !SAVED_OPTIONAL_FIELDS.every((field) => item[field] === undefined || typeof item[field] === 'string')) {
            return false;
        }
        ids.add(item.id);
        return true;
    })) {
        throw new SyntaxError('Некоректна структура обраних подій');
    }
    return items.map(({ id, date, name, location, ...details }) => ({
        id, date, name, location,
        ...copyTextFields(details, SAVED_OPTIONAL_FIELDS)
    }));
}

// Пропускає до картки лише дозволені текстові поля.
function copyTextFields(source, fields) {
    return Object.fromEntries(fields
        .filter((field) => Object.hasOwn(source, field) && typeof source[field] === 'string')
        .map((field) => [field, source[field]]));
}

function normalizeCatalog(items) {
    const required = ['id', 'title', 'category', 'date'];
    const optional = [...CARD_OPTIONAL_FIELDS, 'location'];
    const ids = new Set();
    if (!Array.isArray(items) || !items.every((event) => {
        if (!event || !required.every((field) => Object.hasOwn(event, field) &&
            typeof event[field] === 'string' && event[field].trim()) ||
            ids.has(event.id) || !Number.isFinite(calendarTimestamp(event.date)) ||
            !optional.every((field) => event[field] === undefined || typeof event[field] === 'string')) {
            return false;
        }
        ids.add(event.id);
        return true;
    })) {
        throw new SyntaxError('Некоректна структура JSON від API подій');
    }

    return items.map((event) => ({
        ...copyTextFields(event, [...required, ...optional]),
        dateLabel: event.dateLabel || formatEventDate(event.date)
    }));
}

// Записує JSON обраного для навчального режиму localStorage.
function saveToLocalStorage(items) {
    localStorage.setItem(SAVED_EVENTS_KEY, JSON.stringify(items));
}

// Читає JSON і залишає пошкоджене джерело без змін.
function loadFromLocalStorage() {
    try {
        const value = localStorage.getItem(SAVED_EVENTS_KEY);
        return value === null ? [] : validateSavedItems(JSON.parse(value));
    } catch (error) {
        if (error.name === 'SyntaxError') {
            throw new Error('Дані localStorage пошкоджені. Початковий запис збережено.', { cause: error });
        }
        throw new Error('Не вдалося прочитати обране з localStorage.', { cause: error });
    }
}

// Відкриває IndexedDB і створює сховище під час оновлення схеми.
function openDB() {
    if (!dbConnection) {
        dbConnection = new Promise((resolve, reject) => {
            const request = indexedDB.open('CityEventsDB', 1);
            let blocked = false;
            request.onupgradeneeded = () => {
                if (!request.result.objectStoreNames.contains(SAVED_STORE)) {
                    request.result.createObjectStore(SAVED_STORE, { keyPath: 'id' });
                }
            };
            request.onerror = () => reject(request.error);
            request.onblocked = () => {
                blocked = true;
                reject(new Error('Відкриття бази заблоковано іншою вкладкою.'));
            };
            request.onsuccess = () => {
                const db = request.result;
                if (blocked) {
                    db.close();
                    return;
                }
                db.onversionchange = () => {
                    db.close();
                    dbConnection = undefined;
                };
                resolve(db);
            };
        }).catch((error) => {
            dbConnection = undefined;
            throw error;
        });
    }
    return dbConnection;
}

// Підтверджує результат лише після завершення транзакції.
async function savedTransaction(mode, operate) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(SAVED_STORE, mode);
        transaction.oncomplete = () => resolve(request?.result);
        transaction.onerror = () => reject(transaction.error || new Error('Помилка транзакції IndexedDB.'));
        transaction.onabort = () => reject(transaction.error || new Error('Транзакцію IndexedDB перервано.'));
        let request;
        try {
            request = operate(transaction.objectStore(SAVED_STORE));
        } catch (error) {
            transaction.abort();
            reject(error);
        }
    });
}

// Додає запис або замінює його за тим самим ключем.
function addItem(item) {
    return savedTransaction('readwrite', (store) => store.put(item));
}

// Оновлює збережений знімок за наявним id.
function updateItem(item) {
    return addItem(item);
}

// Читає і перевіряє всі збережені записи після завершення readonly.
async function getAllItems() {
    return validateSavedItems(await savedTransaction('readonly', (store) => store.getAll()));
}

// Видаляє один запис за ключем.
function deleteItem(id) {
    return savedTransaction('readwrite', (store) => store.delete(id));
}

// Переносить старі записи лише в порожній store в межах однієї транзакції.
async function migrateSavedEvents(currentItems) {
    if (localStorage.getItem(MIGRATED_KEY) === '1') {
        return;
    }
    const source = currentItems.length ? [] : loadFromLocalStorage();
    if (!currentItems.length && !source.length) {
        return;
    }

    await savedTransaction('readwrite', (store) => {
        const count = store.count();
        count.onsuccess = () => {
            if (count.result === 0) {
                for (const item of source) {
                    store.put(item);
                }
            }
        };
        return count;
    });
    try {
        localStorage.setItem(MIGRATED_KEY, '1');
    } catch (error) {
        throw new Error('Не вдалося записати прапорець міграції. Перезавантажте сторінку, щоб повторити спробу.', { cause: error });
    }
}

const EventCard = {
    name: 'EventCard',
    inheritAttrs: false,
    emits: ['toggle-saved', 'update-saved'],
    props: {
        id: { type: String, required: true },
        isSaved: Boolean,
        canUpdateSaved: Boolean,
        storageDisabled: Boolean,
        showDetailsLink: { type: Boolean, default: true },
        title: { type: String, required: true },
        category: { type: String, required: true },
        date: { type: String, required: true },
        today: { type: String, required: true },
        datetime: String,
        dateLabel: String,
        englishName: String,
        description: String,
        location: String
    },
    data() {
        return { progressReady: false, progressFrame: null };
    },
    mounted() {
        if (!this.approachProgress || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            this.progressReady = true;
            return;
        }

        // Дає браузеру намалювати порожню смугу перед зміною її ширини.
        this.progressFrame = requestAnimationFrame(() => {
            this.progressFrame = requestAnimationFrame(() => {
                this.progressReady = true;
                this.progressFrame = null;
            });
        });
    },
    beforeUnmount() {
        if (this.progressFrame !== null) {
            cancelAnimationFrame(this.progressFrame);
        }
    },
    computed: {
        daysUntilEvent() {
            return (calendarTimestamp(this.date) - calendarTimestamp(this.today)) / DAY_MS;
        },
        approachProgress() {
            const days = this.daysUntilEvent;
            if (!Number.isFinite(days) || days < 0) {
                return null;
            }
            return Math.max(0, Math.min(100, (APPROACH_DAYS - days) / APPROACH_DAYS * 100));
        },
        progressLabel() {
            return this.approachProgress === null ? '' : this.approachProgress.toFixed(1).replace(/\.0$/, '').replace('.', ',');
        },
        detailsHref() {
            return '#/events/' + encodeURIComponent(this.id);
        },
        dayMessage() {
            const days = this.daysUntilEvent;
            if (!Number.isFinite(days)) {
                return 'Дату події не визначено.';
            }
            if (days === 0) {
                return 'Подія сьогодні';
            }

            const amount = Math.abs(days);
            const dayWord = new Intl.PluralRules('uk').select(amount);
            const label = { one: 'день', few: 'дні', many: 'днів', other: 'дня' }[dayWord];
            return days > 0
                ? `До події: ${amount} ${label}`
                : `Подія минула ${amount} ${label} тому`;
        },
        categoryClass() {
            return {
                'Концерт': 'event-card--concert',
                'Виставка': 'event-card--exhibition',
                'Театр': 'event-card--theater',
                'Свято': 'event-card--holiday'
            }[this.category];
        }
    },
    template: `
        <article class="event-card" :class="categoryClass" :data-category="category">
            <p class="event-category">{{ category }}</p>
            <h3>{{ title }}</h3>
            <p v-if="englishName" class="event-meta">Назва англійською: <span lang="en">{{ englishName }}</span></p>
            <p v-if="description">{{ description }}</p>
            <p v-if="Number.isFinite(daysUntilEvent)" class="event-date">
                {{ datetime && datetime.includes('T') ? 'Дата й час:' : 'Дата:' }}
                <time :datetime="datetime || date">{{ dateLabel || date }}</time>
            </p>
            <p class="event-meta event-days">{{ dayMessage }}</p>
            <div v-if="approachProgress !== null" class="event-progress">
                <p class="event-meta">Наближення: {{ progressLabel }} %</p>
                <div class="event-progress-track" role="progressbar" :aria-label="'Наближення події: ' + title"
                     aria-valuemin="0" aria-valuemax="100" :aria-valuenow="approachProgress"
                     :aria-valuetext="dayMessage + '. Заповнення: ' + progressLabel + ' %.'">
                    <div class="event-progress-fill" :style="{ width: (progressReady ? approachProgress : 0) + '%' }"></div>
                </div>
            </div>
            <p v-if="location" class="event-meta">Місце: {{ location }}</p>
            <div class="saved-actions">
                <button type="button" :disabled="storageDisabled" @click="$emit('toggle-saved', id)"
                        :aria-label="(isSaved ? 'Видалити з обраного: ' : 'Додати в обране: ') + title">
                    {{ isSaved ? 'Видалити з обраного' : 'Додати в обране' }}
                </button>
                <button v-if="canUpdateSaved" type="button" :disabled="storageDisabled"
                        @click="$emit('update-saved', id)" :aria-label="'Оновити збережену версію: ' + title">
                    Оновити збережену версію
                </button>
            </div>
            <a v-if="showDetailsLink" class="event-details-link" :href="detailsHref" data-link
               :aria-label="'Детальніше: ' + title">Детальніше</a>
        </article>
    `
};

Vue.createApp({
    components: { EventCard },
    data() {
        return {
            events: initialEvents.map((event) => ({ ...event })),
            route: matchRoute(location.hash.slice(1) || '/'),
            apiEvents: [],
            filters: [
                { category: '', label: 'Усі' },
                { category: 'Концерт', label: 'Концерти' },
                { category: 'Виставка', label: 'Виставки' },
                { category: 'Театр', label: 'Театр' },
                { category: 'Свято', label: 'Свята' }
            ],
            activeCategory: '',
            form: { title: '', category: '', date: '' },
            titleError: '',
            formMessage: '',
            storageMode: new URLSearchParams(location.search).get('storage') === 'local' ? 'localStorage' : 'IndexedDB',
            savedEvents: [],
            savedLoading: true,
            storageReady: false,
            savedPending: false,
            savedMessage: '',
            savedError: '',
            today: localCalendarDate(),
            midnightTimer: null,
            loading: false,
            initialEventsPending: true,
            catalogLoaded: false,
            catalogError: ''
        };
    },
    computed: {
        savedCount() {
            return this.savedEvents.length;
        },
        savedIds() {
            return new Set(this.savedEvents.map((item) => item.id));
        },
        catalogIds() {
            return new Set(this.allEvents.map((event) => event.id));
        },
        savedCards() {
            return this.savedEvents.map((item) => ({
                ...item,
                title: item.name,
                category: item.category || 'Подія',
                dateLabel: item.dateLabel || formatEventDate(item.date)
            }));
        },
        storageDisabled() {
            return this.savedLoading || !this.storageReady || this.savedPending;
        },
        allEvents() {
            const merged = new Map(this.events.map((event) => [event.id, event]));
            for (const event of this.apiEvents) {
                merged.set(event.id, event);
            }
            return [...merged.values()];
        },
        detailEvent() {
            if (this.route.view !== 'details') {
                return null;
            }
            return this.allEvents.find((event) => event.id === this.route.id)
                || this.savedCards.find((event) => event.id === this.route.id)
                || null;
        },
        pageTitle() {
            const title = this.detailEvent ? this.detailEvent.title : this.route.title;
            return `${title} — ${SITE_TITLE}`;
        },
        upcomingEvents() {
            const today = calendarTimestamp(this.today);
            return this.allEvents
                .map((event) => ({ event, timestamp: calendarTimestamp(event.date) }))
                .filter(({ timestamp }) => timestamp >= today)
                .sort((first, second) => first.timestamp - second.timestamp)
                .slice(0, 3)
                .map(({ event }) => event);
        },
        visibleEvents() {
            return this.activeCategory
                ? this.allEvents.filter((event) => event.category === this.activeCategory)
                : this.allEvents;
        },
        visibleCount() {
            return this.visibleEvents.length;
        },
        catalogMessage() {
            if (!this.catalogLoaded) {
                return '';
            }
            if (!this.apiEvents.length) {
                return 'Сервер повернув порожній каталог.';
            }
            return `Завантажено подій із сервера: ${this.apiEvents.length}.`;
        }
    },
    watch: {
        pageTitle(title) {
            document.title = title;
        }
    },
    mounted() {
        if (!location.hash) {
            history.replaceState(history.state, '', '#/');
        }
        window.addEventListener('hashchange', this.syncRoute);
        this.syncRoute();
        this.refreshToday();
        document.addEventListener('visibilitychange', this.refreshToday);
        this.loadEvents();
        this.initializeSavedEvents();
    },
    beforeUnmount() {
        window.removeEventListener('hashchange', this.syncRoute);
        clearTimeout(this.midnightTimer);
        document.removeEventListener('visibilitychange', this.refreshToday);
    },
    methods: {
        syncRoute() {
            this.route = matchRoute(location.hash.slice(1) || '/');
            document.title = this.pageTitle;
            this.$nextTick(() => {
                this.$refs.pageHeading?.focus();
                if (this.$refs.titleInput && this.titleError) {
                    this.$refs.titleInput.setCustomValidity(this.titleError);
                }
            });
        },
        handleRouteClick(event) {
            if (event.defaultPrevented || event.button !== 0 ||
                event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                return;
            }
            const link = event.target.closest?.('a[data-link]');
            if (!link || link.hasAttribute('download') ||
                (link.target && link.target.toLowerCase() !== '_self')) {
                return;
            }
            const url = new URL(link.href);
            if (url.origin !== location.origin || url.pathname !== location.pathname ||
                url.search !== location.search || !url.hash.startsWith('#/')) {
                return;
            }
            event.preventDefault();
            navigate(url.hash.slice(1));
        },
        async initializeSavedEvents() {
            try {
                if (this.storageMode === 'localStorage') {
                    this.savedEvents = loadFromLocalStorage();
                } else {
                    await openDB();
                    this.savedEvents = await getAllItems();
                    try {
                        await migrateSavedEvents(this.savedEvents);
                    } catch (error) {
                        this.savedEvents = await getAllItems();
                        this.savedError = `Міграцію не завершено. ${error.message}`;
                        console.error('Помилка міграції обраного:', error);
                        return;
                    }
                    this.savedEvents = await getAllItems();
                }
                this.storageReady = true;
            } catch (error) {
                console.error('Помилка відкриття сховища обраного:', error);
                this.savedError = this.storageMode === 'localStorage'
                    ? error.message
                    : 'IndexedDB недоступна або обране не вдалося прочитати.';
            } finally {
                this.savedLoading = false;
            }
        },
        toggleSaved(id) {
            const action = this.savedIds.has(id) ? 'delete' : 'add';
            return this.changeSavedEvent(id, action);
        },
        updateSaved(id) {
            if (this.savedIds.has(id)) {
                return this.changeSavedEvent(id, 'update');
            }
        },
        async changeSavedEvent(id, action) {
            if (this.storageDisabled) {
                return;
            }
            const event = this.allEvents.find((entry) => entry.id === id);
            if (action !== 'delete' && !event) {
                return;
            }

            this.savedPending = true;
            this.savedMessage = '';
            this.savedError = '';
            try {
                const item = action === 'delete' ? null : toSavedItem(event);
                if (this.storageMode === 'localStorage') {
                    const items = loadFromLocalStorage().filter((entry) => entry.id !== id);
                    if (item) {
                        items.push(item);
                    }
                    saveToLocalStorage(items);
                    this.savedEvents = loadFromLocalStorage();
                } else {
                    if (action === 'delete') {
                        await deleteItem(id);
                    } else if (action === 'update') {
                        await updateItem(item);
                    } else {
                        await addItem(item);
                    }
                    this.savedEvents = await getAllItems();
                }

                this.savedMessage = {
                    add: 'Подію збережено.',
                    update: 'Збережену версію оновлено.',
                    delete: 'Подію видалено з обраного.'
                }[action];
            } catch (error) {
                console.error('Помилка зміни обраного:', error);
                this.savedError = error.cause
                    ? error.message
                    : 'Операцію з обраним не вдалося завершити. Спробуйте ще раз.';
            } finally {
                this.savedPending = false;
            }
        },
        refreshToday() {
            clearTimeout(this.midnightTimer);
            const now = new Date();
            this.today = localCalendarDate(now);
            const nextMidnight = new Date(now);
            nextMidnight.setHours(24, 0, 0, 0);
            this.midnightTimer = setTimeout(this.refreshToday, nextMidnight - now);
        },
        validateTitle(input) {
            const title = input.value.trim();
            let message = '';
            if (!title) {
                message = 'Введіть назву події.';
            } else if (Array.from(title).length < 3) {
                message = 'Назва події має містити щонайменше 3 символи';
            }
            input.setCustomValidity(message);
            this.titleError = message;
        },
        addEvent(event) {
            const input = this.$refs.titleInput;
            this.validateTitle(input);
            if (!event.currentTarget.reportValidity()) {
                return;
            }

            const { title, category, date } = this.form;
            this.events.push({
                id: `user-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`,
                title: title.trim(),
                category,
                date,
                dateLabel: formatEventDate(date)
            });
            this.form = { title: '', category: '', date: '' };
            input.setCustomValidity('');
            this.titleError = '';
            this.formMessage = this.activeCategory && category !== this.activeCategory
                ? 'Подію додано. Щоб побачити її, виберіть «Усі» або її категорію.'
                : 'Подію додано.';
        },
        // Оновлює локальний каталог. Деталі використовують уже завантажені дані.
        async loadEvents() {
            if (this.loading) {
                return;
            }

            this.loading = true;
            this.catalogLoaded = false;
            this.catalogError = '';

            try {
                const response = await fetch(API_URL);
                if (!response.ok) {
                    const error = new Error(`API подій HTTP ${response.status}`);
                    error.status = response.status;
                    throw error;
                }

                this.apiEvents = normalizeCatalog(await response.json());
                this.catalogLoaded = true;
            } catch (error) {
                console.error('Помилка завантаження локального каталогу:', error);
                if (error.status === 404) {
                    this.catalogError = 'Дані про події не знайдено';
                } else if (error.status) {
                    this.catalogError = `Сервер подій повернув помилку (HTTP ${error.status}). Спробуйте ще раз пізніше.`;
                } else if (error.name === 'SyntaxError') {
                    this.catalogError = 'Сервер подій повернув дані в неочікуваному форматі.';
                } else {
                    this.catalogError = 'Не вдалося завантажити події. Перевірте з’єднання та спробуйте ще раз';
                }
            } finally {
                this.loading = false;
                this.initialEventsPending = false;
            }
        }
    }
}).mount('#events-app');
