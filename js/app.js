console.log('app.js підключено - Практична робота 11');

const pickRandom = arr => arr[Math.floor(Math.random() * arr.length)];

const generateButton = document.querySelector('#generate-button');
const vegetarianCheckbox = document.querySelector('#vegetarian-only');
const API_URL = 'https://www.themealdb.com/api/json/v1/1/random.php';
const loadingStatus = document.querySelector('#loading-status');
const errorMessage = document.querySelector('#error-message');
const refreshButton = document.querySelector('#refresh-button');

// Завантаження випадкового рецепта з TheMealDB API
// https://www.themealdb.com/api/json/v1/1/random.php
function loadFromLocalStorage() {
    try {
        const saved = localStorage.getItem('favorites');

        if (saved) {
            const recipes = JSON.parse(saved);
            return recipes;
        }

        return [];
    } catch (error) {
        console.error(error);
        return [];
    }
}  

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('RecipeDB', 1);

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains('favorites')) {
                db.createObjectStore('favorites', {
                    keyPath: 'id'
                });
            }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function addItem(item) {
    const db = await openDB();

    return new Promise((resolve, reject) => {
        const tx = db.transaction('favorites', 'readwrite');

        tx.objectStore('favorites').put(item);

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function getAllItems() {
    const db = await openDB();

    return new Promise((resolve, reject) => {
        const tx = db.transaction('favorites', 'readonly');
        const request = tx.objectStore('favorites').getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function deleteItem(id) {
    const db = await openDB();

    return new Promise((resolve, reject) => {
        const tx = db.transaction('favorites', 'readwrite');

        tx.objectStore('favorites').delete(id);

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function migrateFavorites() {
    if (localStorage.getItem('migrated') === 'true') {
        return;
    }

    const oldFavorites = loadFromLocalStorage();
    const dbFavorites = await getAllItems();

    if (dbFavorites.length === 0) {
        for (const item of oldFavorites) {
            await addItem(item);
        }
    }

    localStorage.setItem('migrated', 'true');
}

async function loadRecipe() {
    if (!loadingStatus.hidden) return;
    loadingStatus.hidden = false;
    errorMessage.hidden = true;
    generateButton.disabled = true;
    refreshButton.disabled = true;

    try {
        let url = API_URL;

        // Для вегетаріанських страв отримуємо рецепт з відповідної категорії
        if (vegetarianCheckbox.checked) {
            const listResponse = await fetch(
                'https://www.themealdb.com/api/json/v1/1/filter.php?c=Vegetarian', { cache: 'no-store' }
            );

            if (!listResponse.ok) {
                throw new Error(`HTTP ${listResponse.status}`);
            }

            const listData = await listResponse.json();

            if (!listData.meals || listData.meals.length === 0) {
                throw new Error('Вегетаріанські рецепти не знайдено');
            }

            const selected = pickRandom(listData.meals);

            url = `https://www.themealdb.com/api/json/v1/1/lookup.php?i=${selected.idMeal}`;
        }

        const response = await fetch(url, { cache: 'no-store' });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (!data.meals || data.meals.length === 0) {
            throw new Error('Рецепт не знайдено');
        }

        const meal = data.meals[0];

        const recipe = {
            name: meal.strMeal,
            image: meal.strMealThumb,
            instructions: meal.strInstructions,
            vegetarian: meal.strCategory === 'Vegetarian',
            id: meal.idMeal,
        };
        vm.currentRecipe = recipe;

        vm.recipes.push({
            ...recipe,
            id: vm.recipes.length + 1
        });

    } catch (error) {
        errorMessage.textContent =
            'Не вдалося завантажити рецепт. Спробуйте ще раз.';

        errorMessage.hidden = false;
        console.error(error);

    } finally {
        loadingStatus.hidden = true;
        generateButton.disabled = false;
        refreshButton.disabled = false;
    }
}

// Генерація нового рецепта
generateButton.addEventListener('click', loadRecipe);

// Повторний запит до API
refreshButton.addEventListener('click', loadRecipe);

// Оновлення рецепта при зміні фільтра
vegetarianCheckbox.addEventListener('change', loadRecipe);

// Початкове завантаження рецепта
loadRecipe();

const RandomRecipeCard = {
    props: ['recipe', 'detailMode'],
    emits: ['regenerate', 'add-favorite'],

    template: `
        <article class="recipe-card" :class="{ vegetarian: recipe.vegetarian }">
            <p v-if="recipe.vegetarian" class="veg-badge">
                Вегетаріанська страва
            </p>
            <img v-if="recipe.image" :src="recipe.image" :alt="recipe.name">

            <h3>{{ recipe.name }}</h3>
            <p v-if="recipe.type">{{ recipe.type }}</p>
            <p v-if="recipe.timeMinutes">
                Час приготування: {{ recipe.timeMinutes }} хв.
            </p>
            <p v-if="recipe.instructions">{{ recipe.instructions }}</p>

            <button v-if="!detailMode" type="button" @click="$emit('regenerate')">
                Ще!
            </button>
            <button v-if="!detailMode" type="button" @click="$emit('add-favorite', recipe)">
                Додати до улюблених
            </button>
        </article>
    `
};

function saveToLocalStorage(items) {
    const json = JSON.stringify(items);
    localStorage.setItem('favorites', json);
}

// Таблиця маршрутів застосунку
const routes = [
    { path: '/', view: renderHome },
    { path: '/favorites', view: renderFavorites },
    { path: '/recipe/:id', view: renderRecipeDetail }
];

function renderHome() {
    vm.page = 'home';
}

function renderFavorites() {
    vm.page = 'favorites';
}

function renderRecipeDetail(params) {
    const recipe = vm.favorites.find(
        item => String(item.id) === params.id
    );

    if (!recipe) {
        vm.page = 'not-found';
        return;
    }

    vm.selectedRecipe = {
        ...recipe,
        image: recipe.imageUrl
    };

    vm.page = 'detail';
}

function matchRoute(path) {
    const pathParts = path.split('/').filter(Boolean);

    for (const route of routes) {
        const routeParts = route.path.split('/').filter(Boolean);

        if (routeParts.length !== pathParts.length) {
            continue;
        }

        const params = {};

        const isMatch = routeParts.every((part, i) => {
            if (part.startsWith(':')) {
                params[part.slice(1)] = pathParts[i];
                return true;
            }

            return part === pathParts[i];
        });

        if (isMatch) {
            return { view: route.view, params };
        }
    }

    return null;
}

function renderRoute() {
    const path = location.hash.slice(1) || '/';
    const route = matchRoute(path);

    if (route) {
        route.view(route.params);
    } else {
        vm.page = 'not-found';
    }

    document.querySelector('#generate').hidden =
        vm.page !== 'home';
}

const vueApp = Vue.createApp({
    components: { RandomRecipeCard },
    data() {
        return {
            recipes: [],
            favorites: [],
            currentRecipe: null,
            page: 'home',
            selectedRecipe: null
        };
    },
    methods: {
        async addFavorite(recipe) {
            const exists = this.favorites.some(item => item.id === recipe.id);

            if (exists) return;

            await addItem({
                id: recipe.id,
                name: recipe.name,
                imageUrl: recipe.image
            });

            this.favorites = await getAllItems();
            saveToLocalStorage(this.favorites);
        },

        async removeFavorite(id) {
            await deleteItem(id);
            this.favorites = await getAllItems();
            saveToLocalStorage(this.favorites);
        },

        regenerateRecipe() {
            loadRecipe();
        }
    },

    async mounted() {
        try {
            await migrateFavorites();
            this.favorites = await getAllItems();
            renderRoute();
        } catch (error) {
            console.error(error);
            alert('Не вдалося відкрити IndexedDB.');
        }
    },

    template: `
        <div>
            <section id="recipe" v-if="page === 'home'">
                <h2>Перегляд рецепта</h2>

                <random-recipe-card
                    v-if="currentRecipe"
                    :recipe="currentRecipe"
                    @regenerate="regenerateRecipe"
                    @add-favorite="addFavorite"
                ></random-recipe-card>
            </section>

            <section id="history" v-if="page === 'home'">
                <h2>Історія згенерованих рецептів</h2>

                <p>Згенеровано рецептів за сеанс:
                    {{ recipes.length }}
                </p>

                <div class="cards">
                    <article
                        v-for="item in recipes"
                        :key="item.id"
                        class="history-card"
                    >
                        <img :src="item.image" :alt="item.name">
                        <h3>{{ item.name }}</h3>
                    </article>
                </div>
            </section>

            <section id="favorites" v-if="page === 'favorites'">
            <h2>Улюблені рецепти</h2>

            <p v-if="favorites.length === 0">
                Улюблених рецептів поки немає.
            </p>

            <div class="cards">
                <article
                    v-for="item in favorites"
                    :key="item.id"
                    class="history-card"
                >
                    <img :src="item.imageUrl" :alt="item.name">
                    <h3>
                        <a :href="'#/recipe/' + item.id" data-link>
                            {{ item.name }}
                        </a>
                    </h3>

                    <button type="button" @click="removeFavorite(item.id)">
                        Видалити
                    </button>
                </article>
            </div>
        </section>
        <section v-if="page === 'detail' && selectedRecipe">
            <h2>Перегляд улюбленого рецепта</h2>

            <random-recipe-card
                :recipe="selectedRecipe"
                :detail-mode="true"
            ></random-recipe-card>

            <a href="#/favorites" data-link class="back-link">
                Повернутися до улюблених
            </a>
        </section>

        <section v-if="page === 'not-found'">
            <h2>404 - Сторінку не знайдено</h2>

            <a href="#/" data-link class="back-link">
                Повернутися на головну
            </a>
        </section>
        </div>
    `
});

const vm = vueApp.mount('#vue-app');

window.addEventListener('hashchange', renderRoute);

document.addEventListener('click', event => {
    const link = event.target.closest('a[data-link]');

    if (!link) return;

    event.preventDefault();
    location.hash = link.getAttribute('href');
});

renderRoute();