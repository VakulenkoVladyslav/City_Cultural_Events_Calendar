'use strict';
// Vue 3 обрано через можливість декларативного рендеру та computed без збірки.
const API_URL = 'https://date.nager.at/api/v3/PublicHolidays/2026/UA';
const DAY_MS = 86400000;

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

const EventCard = {
    name: 'EventCard',
    inheritAttrs: false,
    props: {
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
    computed: {
        daysUntilEvent() {
            return (calendarTimestamp(this.date) - calendarTimestamp(this.today)) / DAY_MS;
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
            <p v-if="location" class="event-meta">Місце: {{ location }}</p>
        </article>
    `
};

Vue.createApp({
    components: { EventCard },
    data() {
        return {
            events: initialEvents.map((event) => ({ ...event })),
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
            nextEventId: 1,
            today: localCalendarDate(),
            midnightTimer: null,
            loading: false,
            holidaysLoaded: false,
            holidayError: ''
        };
    },
    computed: {
        allEvents() {
            return [...this.events, ...this.apiEvents];
        },
        visibleEvents() {
            return this.activeCategory
                ? this.allEvents.filter((event) => event.category === this.activeCategory)
                : this.allEvents;
        },
        visibleCount() {
            return this.visibleEvents.length;
        },
        holidayMessage() {
            if (!this.holidaysLoaded) {
                return '';
            }
            if (!this.apiEvents.length) {
                return 'Для України за 2026 рік свят не знайдено.';
            }
            const hint = this.activeCategory && this.activeCategory !== 'Свято'
                ? ' Щоб їх побачити, виберіть «Свята» або «Усі».'
                : '';
            return `Завантажено свят: ${this.apiEvents.length}.${hint}`;
        }
    },
    mounted() {
        this.refreshToday();
        document.addEventListener('visibilitychange', this.refreshToday);
        this.loadHolidays();
    },
    beforeUnmount() {
        clearTimeout(this.midnightTimer);
        document.removeEventListener('visibilitychange', this.refreshToday);
    },
    methods: {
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
                id: `user-${this.nextEventId++}`,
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
        // Завантажує свята з Nager.Date: https://date.nager.at/api/v3/PublicHolidays/2026/UA
        async loadHolidays() {
            if (this.loading) {
                return;
            }

            this.loading = true;
            this.holidaysLoaded = false;
            this.holidayError = '';

            try {
                const response = await fetch(API_URL);
                if (!response.ok) {
                    const error = new Error(`Nager.Date HTTP ${response.status}`);
                    error.status = response.status;
                    throw error;
                }

                const holidays = await response.json();
                if (!Array.isArray(holidays) || !holidays.every((holiday) =>
                    holiday && typeof holiday.date === 'string' && Number.isFinite(calendarTimestamp(holiday.date)) &&
                    typeof holiday.localName === 'string' && holiday.localName.trim() &&
                    typeof holiday.name === 'string' && holiday.name.trim()
                )) {
                    throw new SyntaxError('Некоректна структура JSON від Nager.Date');
                }

                const occurrences = new Map();
                this.apiEvents = holidays.map(({ date, localName, name }) => {
                    const identity = JSON.stringify([date, localName, name]);
                    const occurrence = (occurrences.get(identity) || 0) + 1;
                    occurrences.set(identity, occurrence);
                    return {
                        id: `holiday-${identity}-${occurrence}`,
                        title: localName,
                        englishName: name,
                        category: 'Свято',
                        date,
                        dateLabel: formatEventDate(date)
                    };
                });
                this.holidaysLoaded = true;
            } catch (error) {
                console.error('Помилка завантаження свят Nager.Date:', error);
                if (error.status === 404) {
                    this.holidayError = 'Дані про події не знайдено';
                } else if (error.status) {
                    this.holidayError = `Сервіс свят повернув помилку (HTTP ${error.status}). Спробуйте ще раз пізніше.`;
                } else if (error.name === 'SyntaxError') {
                    this.holidayError = 'Сервіс свят повернув дані в неочікуваному форматі.';
                } else {
                    this.holidayError = 'Не вдалося завантажити події. Перевірте з’єднання та спробуйте ще раз';
                }
            } finally {
                this.loading = false;
            }
        }
    }
}).mount('#events-app');
