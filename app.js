// ===== ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ =====
let currentRecipe = null;
let favorites = JSON.parse(localStorage.getItem('recipe_favorites') || '[]');
let searchHistory = JSON.parse(localStorage.getItem('search_history') || '[]');
let currentOutdoorTab = 'all';
let outdoorRecipesLoaded = 0;
const RECIPES_PER_PAGE = 12;

// ===== УТИЛИТНЫЕ ФУНКЦИИ =====

// Дебаунс для поиска
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func(...args), wait);
    };
}

// Показать уведомление
function showNotification(message, type = 'info') {
    const oldNotifications = document.querySelectorAll('.notification');
    oldNotifications.forEach(n => n.remove());
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check-circle' : 
                        type === 'error' ? 'exclamation-circle' : 
                        'info-circle'}"></i>
        <span>${message}</span>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.classList.add('show');
    }, 10);
    
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Проверить, добавлен ли рецепт в избранное
function isFavorite(recipeId) {
    return Array.isArray(favorites) && favorites.includes(recipeId);
}

// Переключить избранное
function toggleFavorite(recipeId, event = null) {
    if (event) event.stopPropagation();
    
    if (!Array.isArray(favorites)) {
        favorites = [];
    }
    
    const index = favorites.indexOf(recipeId);
    if (index === -1) {
        favorites.push(recipeId);
        showNotification('Добавлено в избранное', 'success');
    } else {
        favorites.splice(index, 1);
        showNotification('Удалено из избранного', 'info');
    }
    
    localStorage.setItem('recipe_favorites', JSON.stringify(favorites));
    
    // Обновить все кнопки избранного для этого рецепта
    updateFavoriteButtons(recipeId);
    
    // Если мы на экране избранного, обновить его
    if (document.getElementById('favorites-screen').classList.contains('active')) {
        loadFavorites();
    }
}

// Обновить все кнопки избранного для рецепта
function updateFavoriteButtons(recipeId) {
    const isFav = isFavorite(recipeId);
    
    // Обновить кнопки в карточках
    document.querySelectorAll(`.favorite-btn-small[onclick*="${recipeId}"] i`).forEach(icon => {
        icon.className = isFav ? 'fas fa-heart active' : 'fas fa-heart';
    });
    
    // Обновить большую кнопку на странице рецепта
    const bigHeart = document.querySelector(`.favorite-btn[onclick*="${recipeId}"] i`);
    if (bigHeart) {
        bigHeart.className = isFav ? 'fas fa-heart active' : 'fas fa-heart';
        const textSpan = bigHeart.nextElementSibling;
        if (textSpan) {
            textSpan.textContent = isFav ? 'В избранном' : 'В избранное';
        }
    }
}

// Получить URL изображения для рецепта
function getRecipeImage(recipe, size = '400x300') {
    if (!recipe) return 'https://images.unsplash.com/photo-1490818387583-1baba5e638af?fit=crop&w=400&h=300';
    
    const keywords = [
        recipe.category || 'food',
        recipe.cuisine || 'cooking',
        'recipe',
        'dish'
    ].filter(Boolean).join(',');
    
    const dimensions = size.split('x');
    const width = dimensions[0] || '400';
    const height = dimensions[1] || '300';
    
    return `https://source.unsplash.com/featured/${width}x${height}/?${encodeURIComponent(keywords)}`;
}

// ===== НАВИГАЦИЯ =====

function showScreen(screenId, data = null) {
    // Скрыть все экраны
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });
    
    // Обновить нижнюю навигацию
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Показать выбранный экран
    const screenElement = document.getElementById(`${screenId}-screen`);
    if (screenElement) {
        screenElement.classList.add('active');
        
        // Активировать соответствующую иконку в навигации
        const navItem = document.querySelector(`.nav-item[onclick*="showScreen('${screenId}')"]`);
        if (navItem) {
            navItem.classList.add('active');
        }
    }
    
    // Обновить заголовок
    const titles = {
        'home': '1000 Рецептов',
        'categories': 'Категории',
        'outdoor': 'На огне',
        'cuisines': 'Кухни мира',
        'favorites': 'Избранное',
        'recipe': 'Рецепт'
    };
    
    const titleElement = document.getElementById('current-screen-title');
    if (titleElement && titles[screenId]) {
        titleElement.textContent = titles[screenId];
    }
    
    // Показать/скрыть кнопку "Назад"
    const backBtn = document.getElementById('back-btn');
    if (backBtn) {
        backBtn.style.display = screenId === 'recipe' ? 'flex' : 'none';
    }
    
    // Загрузить контент для экрана
    setTimeout(() => loadScreenContent(screenId, data), 10);
}

function loadScreenContent(screenId, data) {
    switch (screenId) {
        case 'home':
            loadHomeScreen();
            break;
        case 'categories':
            loadCategoriesScreen();
            break;
        case 'outdoor':
            loadOutdoorScreen();
            break;
        case 'cuisines':
            loadCuisinesScreen();
            break;
        case 'favorites':
            loadFavorites();
            break;
        case 'recipe':
            if (data && data.recipeId) {
                showRecipePage(data.recipeId);
            }
            break;
    }
}

function goBack() {
    showScreen('home');
}

// ===== ЗАГРУЗКА ЭКРАНОВ =====

function loadHomeScreen() {
    // Рецепт дня
    loadRecipeOfTheDay();
    
    // Быстрые рецепты
    loadQuickRecipes();
    
    // Рекомендуемые рецепты
    loadFeaturedRecipes();
    
    // Статистика
    updateStats();
}

function loadRecipeOfTheDay() {
    const container = document.getElementById('recipe-of-the-day');
    if (!container) return;
    
    const recipes = recipesDatabase.recipes;
    const today = new Date().getDate();
    const recipeIndex = today % recipes.length;
    const recipe = recipes[recipeIndex];
    
    if (!recipe) return;
    
    const isFav = isFavorite(recipe.id);
    
    container.innerHTML = `
        <div class="recipe-day-card" onclick="showRecipePage(${recipe.id})">
            <div class="day-badge">Рецепт дня</div>
            <img src="${getRecipeImage(recipe, '400x250')}" 
                 alt="${recipe.title}"
                 loading="lazy"
                 onerror="this.src='https://images.unsplash.com/photo-1490818387583-1baba5e638af?fit=crop&w=400&h=250'">
            <div class="day-recipe-info">
                <h3>${recipe.title}</h3>
                <p>${recipe.description}</p>
                <div class="day-meta">
                    <span><i class="fas fa-flag"></i> ${recipesDatabase.cuisines[recipe.cuisine] || recipe.cuisine}</span>
                    <span><i class="fas fa-clock"></i> ${recipe.time}</span>
                    <span><i class="fas fa-fire"></i> ${recipesDatabase.difficulties[recipe.difficulty]}</span>
                </div>
                <div class="day-actions">
                    <button class="btn-primary" onclick="event.stopPropagation(); showRecipePage(${recipe.id})">
                        Смотреть рецепт
                    </button>
                    <button class="favorite-btn-small" onclick="toggleFavorite(${recipe.id}, event)">
                        <i class="fas fa-heart ${isFav ? 'active' : ''}"></i>
                    </button>
                </div>
            </div>
        </div>
    `;
}

function loadQuickRecipes() {
    const container = document.getElementById('quick-recipes');
    if (!container) return;
    
    const quickRecipes = recipesDatabase.recipes
        .filter(recipe => {
            const time = recipe.time.toLowerCase();
            return time.includes('мин') || (parseInt(time) && parseInt(time) <= 30);
        })
        .slice(0, 6);
    
    if (quickRecipes.length === 0) return;
    
    container.innerHTML = quickRecipes.map(recipe => `
        <div class="quick-recipe-card" onclick="showRecipePage(${recipe.id})">
            <div class="quick-time">${recipe.time}</div>
            <h4>${recipe.title}</h4>
            <p>${recipe.description.substring(0, 60)}...</p>
            <div class="quick-cuisine">${recipesDatabase.cuisines[recipe.cuisine] || recipe.cuisine}</div>
        </div>
    `).join('');
}

function loadFeaturedRecipes() {
    const container = document.getElementById('featured-recipes');
    if (!container) return;
    
    const featuredIds = [1, 2, 101, 151, 451, 651, 751, 951];
    const featuredRecipes = featuredIds
        .map(id => recipesDatabase.getRecipeById(id))
        .filter(Boolean)
        .slice(0, 8);
    
    if (featuredRecipes.length === 0) return;
    
    container.innerHTML = featuredRecipes.map(recipe => `
        <div class="featured-recipe-card" onclick="showRecipePage(${recipe.id})">
            <img src="${getRecipeImage(recipe, '400x250')}" 
                 alt="${recipe.title}"
                 loading="lazy"
                 onerror="this.src='https://images.unsplash.com/photo-1490818387583-1baba5e638af?fit=crop&w=400&h=250'">
            <div class="featured-overlay">
                <h3>${recipe.title}</h3>
                <div class="featured-meta">
                    <span>${recipesDatabase.cuisines[recipe.cuisine] || recipe.cuisine}</span>
                    <span>${recipe.time}</span>
                </div>
            </div>
        </div>
    `).join('');
}

function loadCategoriesScreen() {
    const container = document.querySelector('.categories-grid');
    if (!container) {
        console.log('Контейнер категорий не найден');
        return;
    }
    
    console.log('Загрузка категорий...');
    
    let html = '';
    const categories = recipesDatabase.categories;
    
    for (const [key, value] of Object.entries(categories)) {
        const count = recipesDatabase.getRecipesByCategory(key).length;
        const icon = getCategoryIcon(key);
        html += `
            <div class="category-card" onclick="showCategoryRecipes('${key}')">
                <i class="fas ${icon}"></i>
                <h3>${value}</h3>
                <p>${count} рецептов</p>
            </div>
        `;
    }
    
    container.innerHTML = html;
    console.log('Категории загружены:', Object.keys(categories).length);
}

function loadCuisinesScreen() {
    const container = document.querySelector('.cuisines-grid');
    if (!container) {
        console.log('Контейнер кухонь не найден');
        return;
    }
    
    console.log('Загрузка кухонь...');
    
    let html = '';
    const cuisines = recipesDatabase.cuisines;
    
    for (const [key, value] of Object.entries(cuisines)) {
        const count = recipesDatabase.getRecipesByCuisine(key).length;
        html += `
            <div class="cuisine-card" onclick="loadCuisineRecipes('${key}')">
                <i class="fas fa-flag"></i>
                <h3>${value}</h3>
                <p>${count} рецептов</p>
            </div>
        `;
    }
    
    container.innerHTML = html;
    console.log('Кухни загружены:', Object.keys(cuisines).length);
}

function getCategoryIcon(category) {
    const icons = {
        'meat': 'fa-drumstick-bite',
        'fish': 'fa-fish',
        'poultry': 'fa-drumstick',
        'vegetarian': 'fa-leaf',
        'soups': 'fa-utensil-spoon',
        'salads': 'fa-apple-alt',
        'desserts': 'fa-ice-cream',
        'drinks': 'fa-glass-martini',
        'sauces': 'fa-flask',
        'baked': 'fa-bread-slice',
        'grill': 'fa-fire',
        'barbecue': 'fa-fire',
        'shashlik': 'fa-utensils',
        'smoking': 'fa-smoking',
        'pasta': 'fa-pizza-slice',
        'breakfast': 'fa-bacon',
        'snacks': 'fa-cheese',
        'canning': 'fa-jar',
        'holiday': 'fa-gift',
        'quick': 'fa-bolt',
        'stews': 'fa-pot',
        'fried': 'fa-fire',
        'steamed': 'fa-cloud',
        'dairy': 'fa-cheese',
        'soups_outdoor': 'fa-campground'
    };
    return icons[category] || 'fa-utensils';
}

function loadOutdoorScreen() {
    const recipes = getOutdoorRecipes(currentOutdoorTab);
    const container = document.getElementById('outdoor-recipes');
    
    if (!container) return;
    
    if (recipes.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-fire"></i>
                <h3>Рецепты не найдены</h3>
                <p>Попробуйте выбрать другую категорию</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = recipes.map(recipe => createRecipeCard(recipe)).join('');
    
    // Обновить активную вкладку
    document.querySelectorAll('.outdoor-tabs .tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    const activeTab = document.querySelector(`.tab-btn[onclick*="'${currentOutdoorTab}'"]`);
    if (activeTab) {
        activeTab.classList.add('active');
    }
}

function getOutdoorRecipes(category = 'all') {
    const allOutdoor = recipesDatabase.recipes.filter(recipe => recipe.type === 'outdoor');
    
    if (category === 'all') {
        outdoorRecipesLoaded = RECIPES_PER_PAGE;
        return allOutdoor.slice(0, RECIPES_PER_PAGE);
    }
    
    const filtered = allOutdoor.filter(recipe => recipe.category === category);
    outdoorRecipesLoaded = filtered.length;
    return filtered.slice(0, RECIPES_PER_PAGE);
}

function loadMoreOutdoorRecipes() {
    const allOutdoor = recipesDatabase.recipes.filter(recipe => recipe.type === 'outdoor');
    const container = document.getElementById('outdoor-recipes');
    
    if (!container) return;
    
    let nextRecipes = [];
    
    if (currentOutdoorTab === 'all') {
        nextRecipes = allOutdoor.slice(outdoorRecipesLoaded, outdoorRecipesLoaded + RECIPES_PER_PAGE);
    } else {
        const filtered = allOutdoor.filter(recipe => recipe.category === currentOutdoorTab);
        nextRecipes = filtered.slice(outdoorRecipesLoaded, outdoorRecipesLoaded + RECIPES_PER_PAGE);
    }
    
    outdoorRecipesLoaded += nextRecipes.length;
    
    if (nextRecipes.length > 0) {
        container.innerHTML += nextRecipes.map(recipe => createRecipeCard(recipe)).join('');
        showNotification(`Загружено еще ${nextRecipes.length} рецептов`, 'success');
    } else {
        showNotification('Больше рецептов нет', 'info');
    }
}

function loadFavorites() {
    const container = document.getElementById('favorites-list');
    const emptyState = document.getElementById('empty-favorites');
    const statsContainer = document.getElementById('favorites-stats');
    
    if (!container) return;
    
    const favoriteRecipes = getFavoriteRecipes();
    
    if (!favoriteRecipes || favoriteRecipes.length === 0) {
        if (emptyState) emptyState.style.display = 'block';
        if (statsContainer) statsContainer.style.display = 'none';
        container.innerHTML = '';
    } else {
        if (emptyState) emptyState.style.display = 'none';
        if (statsContainer) statsContainer.style.display = 'grid';
        
        container.innerHTML = favoriteRecipes.map(recipe => createRecipeCard(recipe)).join('');
        updateFavoritesStats(favoriteRecipes);
    }
}

function getFavoriteRecipes() {
    if (!Array.isArray(favorites) || favorites.length === 0) return [];
    
    return favorites
        .map(id => recipesDatabase.getRecipeById(id))
        .filter(Boolean);
}

// ===== КАРТОЧКИ РЕЦЕПТОВ =====

function createRecipeCard(recipe) {
    if (!recipe) return '';
    
    const isFav = isFavorite(recipe.id);
    
    return `
        <div class="recipe-card" onclick="showRecipePage(${recipe.id})">
            <div class="recipe-preview">
                <img src="${getRecipeImage(recipe, '300x200')}" 
                     alt="${recipe.title}"
                     loading="lazy"
                     onerror="this.src='https://images.unsplash.com/photo-1490818387583-1baba5e638af?fit=crop&w=300&h=200'">
                <div class="recipe-time">${recipe.time}</div>
                <div class="recipe-difficulty ${recipe.difficulty}">
                    ${recipesDatabase.difficulties[recipe.difficulty]}
                </div>
            </div>
            <div class="recipe-details">
                <h4>${recipe.title}</h4>
                <div class="recipe-meta-small">
                    <span><i class="fas fa-flag"></i> ${recipesDatabase.cuisines[recipe.cuisine] || recipe.cuisine}</span>
                    <span><i class="fas fa-utensils"></i> ${recipe.servings} порции</span>
                </div>
                <p class="recipe-card-description">${recipe.description.substring(0, 80)}...</p>
                <div class="recipe-card-tags">
                    ${(recipe.tags || []).slice(0, 3).map(tag => `<span class="tag">${tag}</span>`).join('')}
                </div>
                <button class="favorite-btn-small" onclick="toggleFavorite(${recipe.id}, event)">
                    <i class="fas fa-heart ${isFav ? 'active' : ''}"></i>
                </button>
            </div>
        </div>
    `;
}

// ===== СТРАНИЦА РЕЦЕПТА =====

function showRecipePage(recipeId) {
    const recipe = recipesDatabase.getRecipeById(recipeId);
    if (!recipe) {
        showNotification('Рецепт не найден', 'error');
        return;
    }
    
    currentRecipe = recipe;
    const container = document.getElementById('recipe-screen').querySelector('.container');
    
    if (!container) return;
    
    const isFav = isFavorite(recipeId);
    
    container.innerHTML = `
        <button class="back-btn" onclick="goBack()">
            <i class="fas fa-arrow-left"></i> Назад
        </button>
        
        <div class="recipe-header">
            <h1>${recipe.title}</h1>
            <div class="recipe-meta-large">
                <span><i class="fas fa-flag"></i> ${recipesDatabase.cuisines[recipe.cuisine] || recipe.cuisine}</span>
                <span><i class="fas fa-clock"></i> ${recipe.time}</span>
                <span><i class="fas fa-utensils"></i> ${recipe.servings} порции</span>
                <span><i class="fas fa-fire"></i> ${recipesDatabase.difficulties[recipe.difficulty]}</span>
                ${recipe.calories ? `<span><i class="fas fa-bolt"></i> ${recipe.calories} ккал</span>` : ''}
            </div>
            ${recipe.tags && recipe.tags.length > 0 ? `
                <div class="recipe-tags-container">
                    ${recipe.tags.map(tag => `<span class="recipe-tag">${tag}</span>`).join('')}
                </div>
            ` : ''}
            <button class="favorite-btn" onclick="toggleFavorite(${recipe.id})">
                <i class="fas fa-heart ${isFav ? 'active' : ''}"></i>
                ${isFav ? 'В избранном' : 'В избранное'}
            </button>
        </div>
        
        <div class="recipe-content">
            <div class="recipe-section">
                <h2><i class="fas fa-info-circle"></i> Описание</h2>
                <p class="recipe-description">${recipe.description}</p>
            </div>
            
            <div class="recipe-section">
                <h2><i class="fas fa-list"></i> Ингредиенты</h2>
                <ul class="ingredients-list">
                    ${(recipe.ingredients || []).map(ing => `
                        <li>
                            <span class="ingredient-name">${ing.name}</span>
                            <span class="ingredient-amount">${ing.amount} ${ing.unit}</span>
                        </li>
                    `).join('')}
                </ul>
            </div>
            
            <div class="recipe-section">
                <h2><i class="fas fa-list-ol"></i> Приготовление</h2>
                <ol class="steps-list">
                    ${(recipe.steps || []).map((step, index) => `
                        <li>
                            <span class="step-number">${index + 1}</span>
                            <span class="step-text">${step}</span>
                        </li>
                    `).join('')}
                </ol>
            </div>
            
            ${recipe.tips && recipe.tips.length > 0 ? `
            <div class="recipe-section tips">
                <h2><i class="fas fa-lightbulb"></i> Советы</h2>
                <ul class="tips-list">
                    ${recipe.tips.map(tip => `<li>${tip}</li>`).join('')}
                </ul>
            </div>
            ` : ''}
            
            ${recipe.equipment && recipe.equipment.length > 0 ? `
            <div class="recipe-section">
                <h2><i class="fas fa-tools"></i> Понадобится</h2>
                <ul class="equipment-list">
                    ${recipe.equipment.map(item => `<li><i class="fas fa-check"></i> ${item}</li>`).join('')}
                </ul>
            </div>
            ` : ''}
            
            ${recipe.season && recipe.season.length > 0 ? `
            <div class="recipe-section">
                <h2><i class="fas fa-calendar-alt"></i> Сезон</h2>
                <div class="season-tags">
                    ${recipe.season.map(s => `<span class="season-tag ${s.toLowerCase()}">${s}</span>`).join('')}
                </div>
            </div>
            ` : ''}
        </div>
    `;
    
    showScreen('recipe');
}

// ===== ПОИСК =====

function showSearch() {
    const modal = document.getElementById('search-modal');
    if (modal) {
        modal.style.display = 'flex';
        
        // Фокус на поле ввода
        setTimeout(() => {
            const input = document.getElementById('search-input');
            if (input) {
                input.focus();
                input.value = '';
            }
        }, 100);
        
        // Показать историю поиска
        showSearchHistory();
    }
}

function closeSearch() {
    const modal = document.getElementById('search-modal');
    if (modal) {
        modal.style.display = 'none';
        const input = document.getElementById('search-input');
        if (input) input.value = '';
        document.getElementById('search-results').innerHTML = `
            <div class="no-results">
                <i class="fas fa-search"></i>
                <h3>Начните поиск</h3>
                <p>Введите название рецепта, ингредиент или тег</p>
            </div>
        `;
    }
}

function searchRecipes() {
    const query = document.getElementById('search-input').value.trim();
    const container = document.getElementById('search-results');
    
    if (!query) {
        container.innerHTML = `
            <div class="no-results">
                <i class="fas fa-search"></i>
                <h3>Начните поиск</h3>
                <p>Введите название рецепта, ингредиент или тег</p>
            </div>
        `;
        return;
    }
    
    // Сохранить в историю
    if (!searchHistory.includes(query)) {
        searchHistory.unshift(query);
        if (searchHistory.length > 10) {
            searchHistory.pop();
        }
        localStorage.setItem('search_history', JSON.stringify(searchHistory));
        showSearchHistory();
    }
    
    const results = recipesDatabase.searchRecipes(query);
    
    if (results.length === 0) {
        container.innerHTML = `
            <div class="no-results">
                <i class="fas fa-search"></i>
                <h3>Рецепты не найдены</h3>
                <p>Попробуйте изменить запрос</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = results.slice(0, 20).map(recipe => `
        <div class="search-result-item" onclick="showRecipePage(${recipe.id}); closeSearch();">
            <div class="result-header">
                <h4>${recipe.title}</h4>
                <span class="result-cuisine">${recipesDatabase.cuisines[recipe.cuisine] || recipe.cuisine}</span>
            </div>
            <p class="result-description">${recipe.description}</p>
            <div class="result-meta">
                <span><i class="fas fa-clock"></i> ${recipe.time}</span>
                <span><i class="fas fa-utensils"></i> ${recipe.servings} порции</span>
                <span><i class="fas fa-fire"></i> ${recipesDatabase.difficulties[recipe.difficulty]}</span>
            </div>
            <div class="result-tags">
                ${(recipe.tags || []).slice(0, 3).map(tag => `<span class="tag">${tag}</span>`).join('')}
            </div>
        </div>
    `).join('');
}

function showSearchHistory() {
    const container = document.getElementById('search-history');
    if (!container) return;
    
    if (!searchHistory || searchHistory.length === 0) {
        container.innerHTML = '';
        return;
    }
    
    const safeSearchHistory = searchHistory.slice(0, 5);
    
    container.innerHTML = `
        <h4>История поиска:</h4>
        <div class="history-items">
            ${safeSearchHistory.map(query => `
                <div class="history-item" onclick="document.getElementById('search-input').value = '${query.replace(/'/g, "\\'")}'; searchRecipes();">
                    <i class="fas fa-history"></i>
                    <span>${query}</span>
                </div>
            `).join('')}
        </div>
    `;
}

// ===== СТАТИСТИКА =====

function updateStats() {
    try {
        const stats = recipesDatabase.getRecipeStatistics();
        const totalEl = document.getElementById('total-recipes');
        const outdoorEl = document.getElementById('outdoor-recipes-count');
        const cuisinesEl = document.getElementById('cuisines-count');
        const quickEl = document.getElementById('quick-recipes-count');
        
        if (totalEl) totalEl.textContent = stats.total;
        if (outdoorEl) outdoorEl.textContent = stats.outdoor;
        if (cuisinesEl) cuisinesEl.textContent = Object.keys(stats.byCuisine).length;
        if (quickEl) quickEl.textContent = stats.quick;
    } catch (e) {
        console.log('Ошибка загрузки статистики:', e);
    }
}

function updateFavoritesStats(recipes) {
    if (!recipes || recipes.length === 0) return;
    
    const outdoorCount = recipes.filter(r => r.type === 'outdoor').length;
    const cuisines = [...new Set(recipes.map(r => r.cuisine))].length;
    
    const outdoorEl = document.getElementById('favorites-outdoor');
    const cuisinesEl = document.getElementById('favorites-cuisines');
    const totalEl = document.getElementById('favorites-total');
    
    if (outdoorEl) outdoorEl.textContent = outdoorCount;
    if (cuisinesEl) cuisinesEl.textContent = cuisines;
    if (totalEl) totalEl.textContent = recipes.length;
}

// ===== КАТЕГОРИИ И ВКЛАДКИ =====

function showOutdoorTab(category) {
    currentOutdoorTab = category;
    outdoorRecipesLoaded = 0;
    loadOutdoorScreen();
}

function loadCuisineRecipes(cuisine) {
    const recipes = recipesDatabase.getRecipesByCuisine(cuisine);
    const cuisineName = recipesDatabase.cuisines[cuisine] || cuisine;
    
    if (!recipes || recipes.length === 0) {
        showNotification('Рецепты не найдены', 'info');
        return;
    }
    
    // Создаем новый контейнер для отображения рецептов кухни
    const homeScreen = document.getElementById('home-screen');
    if (!homeScreen) return;
    
    homeScreen.innerHTML = `
        <div class="container">
            <button class="back-btn" onclick="showScreen('cuisines')">
                <i class="fas fa-arrow-left"></i> Назад к кухням
            </button>
            <h1 class="screen-title">${cuisineName}</h1>
            <p class="screen-description">${recipes.length} рецептов</p>
            <div class="recipes-grid">
                ${recipes.slice(0, 12).map(recipe => createRecipeCard(recipe)).join('')}
            </div>
            ${recipes.length > 12 ? `
                <button class="btn-primary load-more-btn" onclick="loadMoreCuisineRecipes('${cuisine}')">
                    <i class="fas fa-plus"></i> Показать ещё (${recipes.length - 12})
                </button>
            ` : ''}
        </div>
    `;
    
    showScreen('home');
}

function loadMoreCuisineRecipes(cuisine) {
    const recipes = recipesDatabase.getRecipesByCuisine(cuisine);
    const container = document.querySelector('.recipes-grid');
    
    if (container) {
        const loadedCount = container.children.length;
        const nextRecipes = recipes.slice(loadedCount, loadedCount + 12);
        
        if (nextRecipes.length > 0) {
            container.innerHTML += nextRecipes.map(recipe => createRecipeCard(recipe)).join('');
            showNotification(`Загружено еще ${nextRecipes.length} рецептов`, 'success');
        } else {
            showNotification('Больше рецептов нет', 'info');
        }
    }
}

function showCategoryRecipes(category) {
    const recipes = recipesDatabase.getRecipesByCategory(category);
    const categoryName = recipesDatabase.categories[category] || category;
    
    if (!recipes || recipes.length === 0) {
        showNotification('Рецепты не найдены', 'info');
        return;
    }
    
    // Создаем новый контейнер для отображения рецептов категории
    const homeScreen = document.getElementById('home-screen');
    if (!homeScreen) return;
    
    homeScreen.innerHTML = `
        <div class="container">
            <button class="back-btn" onclick="showScreen('categories')">
                <i class="fas fa-arrow-left"></i> Назад к категориям
            </button>
            <h1 class="screen-title">${categoryName}</h1>
            <p class="screen-description">${recipes.length} рецептов</p>
            <div class="recipes-grid">
                ${recipes.slice(0, 12).map(recipe => createRecipeCard(recipe)).join('')}
            </div>
            ${recipes.length > 12 ? `
                <button class="btn-primary load-more-btn" onclick="loadMoreCategoryRecipes('${category}')">
                    <i class="fas fa-plus"></i> Показать ещё (${recipes.length - 12})
                </button>
            ` : ''}
        </div>
    `;
    
    showScreen('home');
}

function loadMoreCategoryRecipes(category) {
    const recipes = recipesDatabase.getRecipesByCategory(category);
    const container = document.querySelector('.recipes-grid');
    
    if (container) {
        const loadedCount = container.children.length;
        const nextRecipes = recipes.slice(loadedCount, loadedCount + 12);
        
        if (nextRecipes.length > 0) {
            container.innerHTML += nextRecipes.map(recipe => createRecipeCard(recipe)).join('');
            showNotification(`Загружено еще ${nextRecipes.length} рецептов`, 'success');
        } else {
            showNotification('Больше рецептов нет', 'info');
        }
    }
}

// ===== ИНИЦИАЛИЗАЦИЯ =====

function initApp() {
    console.log('Инициализация приложения...');
    
    // Загрузить данные из localStorage
    try {
        const savedFavorites = localStorage.getItem('recipe_favorites');
        const savedHistory = localStorage.getItem('search_history');
        
        if (savedFavorites) {
            favorites = JSON.parse(savedFavorites);
        }
        
        if (savedHistory) {
            searchHistory = JSON.parse(savedHistory);
        }
    } catch (e) {
        console.log('Ошибка загрузки данных:', e);
        favorites = [];
        searchHistory = [];
    }
    
    // Настроить поиск
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        const debouncedSearch = debounce(searchRecipes, 300);
        searchInput.addEventListener('input', () => debouncedSearch());
        
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                searchRecipes();
            }
        });
    }
    
    // Закрытие модального окна по клику вне его
    document.addEventListener('click', (e) => {
        const modal = document.getElementById('search-modal');
        if (modal && e.target === modal) {
            closeSearch();
        }
    });
    
    // Закрытие по Escape
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeSearch();
        }
    });
    
    // Загрузить начальный экран
    loadHomeScreen();
    
    // Показать приветственное сообщение
    setTimeout(() => {
        const stats = recipesDatabase.getRecipeStatistics();
        showNotification(`Добро пожаловать! Доступно ${stats.total} рецептов`, 'info');
    }, 1500);
    
    console.log('Приложение инициализировано');
}

// Запустить приложение после загрузки DOM
document.addEventListener('DOMContentLoaded', initApp);

// Экспортировать функции в глобальную область видимости
window.showScreen = showScreen;
window.goBack = goBack;
window.showSearch = showSearch;
window.closeSearch = closeSearch;
window.searchRecipes = searchRecipes;
window.showRecipePage = showRecipePage;
window.toggleFavorite = toggleFavorite;
window.showOutdoorTab = showOutdoorTab;
window.loadCuisineRecipes = loadCuisineRecipes;
window.showCategoryRecipes = showCategoryRecipes;
window.loadMoreOutdoorRecipes = loadMoreOutdoorRecipes;
window.loadMoreCuisineRecipes = loadMoreCuisineRecipes;
window.loadMoreCategoryRecipes = loadMoreCategoryRecipes;