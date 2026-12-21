let games = JSON.parse(localStorage.getItem('games')) || [];
let currentTab = 'libreria';
let pendingGame = null;

const modalAdd = document.getElementById('modalAdd');
const modalDetails = document.getElementById('modalDetails');
const btnAddGame = document.getElementById('btnAddGame');
const formAddGame = document.getElementById('formAddGame');
const gamesGrid = document.getElementById('gamesGrid');
const searchResult = document.getElementById('searchResult');
const gameDetails = document.getElementById('gameDetails');

const gameNameInput = document.getElementById('gameName');
const autocompleteList = document.getElementById('autocompleteList');
let debounceTimer;

const carouselStage = document.getElementById('carouselStage');
const carThumbs = document.getElementById('carThumbs');
const carSideTab = document.getElementById('carSideTab');
let carouselGames = [];
let carIndex = 0;
let carTimer = null;

/* ===== HELPERS DE TIEMPO ===== */
function hoursValue(g) { const h = parseInt(g.hours); return (h && h > 0) ? h : null; }

function timeChip(g) {
    const h = hoursValue(g);
    return h ? `<span class="time-chip"><span class="num">${h}</span><span class="u">HRS</span></span>`
             : `<span class="time-chip empty">SIN DATO</span>`;
}
function timeHero(g) {
    const h = hoursValue(g);
    return h ? `<div class="time-hero"><span class="big">${h}</span><span class="lbl">HORAS<br>ESTIMADAS</span></div>`
             : `<div class="time-hero empty"><span class="big">SIN DATO</span><span class="lbl">COMPLÉTALO ABAJO</span></div>`;
}
function carHours(g) {
    const h = hoursValue(g);
    return h ? `<span class="car-hours"><span class="big">${h}</span><span class="unit">HRS ESTIMADAS</span></span>`
             : `<span class="car-hours empty"><span class="big">—</span><span class="unit">SIN DATO</span></span>`;
}

document.addEventListener('DOMContentLoaded', () => {
    renderGames();
    renderCarousel();
    setupEventListeners();
    loadTheme();
});

function setupEventListeners() {
    btnAddGame.addEventListener('click', () => { modalAdd.style.display = 'block'; gameNameInput.focus(); });

    document.querySelectorAll('.close').forEach(close => {
        close.addEventListener('click', () => {
            modalAdd.style.display = 'none';
            modalDetails.style.display = 'none';
            searchResult.innerHTML = '';
            autocompleteList.innerHTML = '';
            pendingGame = null;
        });
    });

    window.addEventListener('click', (e) => {
        if (e.target === modalAdd) { modalAdd.style.display = 'none'; autocompleteList.innerHTML = ''; pendingGame = null; }
        if (e.target === modalDetails) modalDetails.style.display = 'none';
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentTab = btn.dataset.tab;
            renderGames();
        });
    });

    // Toggle de tema (cycle: verde → gris → rojo → verde)
    document.getElementById('btnTheme').addEventListener('click', cycleTheme);

    // Export/Import JSON
    document.getElementById('btnExport').addEventListener('click', exportJSON);
    document.getElementById('btnImport').addEventListener('click', () => document.getElementById('fileImport').click());
    document.getElementById('fileImport').addEventListener('change', importJSON);

    // Autocompletado OPCIONAL
    gameNameInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        const query = e.target.value.trim();
        if (query.length < 3) { autocompleteList.innerHTML = ''; return; }
        debounceTimer = setTimeout(async () => {
            try {
                const response = await fetch(`${CONFIG.RAWG_BASE_URL}/games?key=${CONFIG.RAWG_API_KEY}&search=${encodeURIComponent(query)}&page_size=5`);
                const data = await response.json();
                renderAutocomplete(data.results);
            } catch (err) { console.error(err); }
        }, 500);
    });

    // SUBMIT = buscar y mostrar preview
    formAddGame.addEventListener('submit', async (e) => {
        e.preventDefault();
        const gameName = document.getElementById('gameName').value.trim();
        const platform = document.getElementById('gamePlatform').value;
        const status = document.getElementById('gameStatus').value;
        searchResult.innerHTML = '<p style="color: var(--neon-green);">>> CONSULTANDO BASE DE DATOS...</p>';
        autocompleteList.innerHTML = '';
        try {
            const gameData = await searchGame(gameName);
            if (gameData) {
                pendingGame = {
                    name: gameData.name,
                    platform,
                    status,
                    hours: gameData.playtime || null,
                    cover: gameData.background_image || 'https://via.placeholder.com/200x250/111111/39ff14?text=NO+IMAGE',
                    genre: gameData.genres?.[0]?.name || 'Sin género'
                };
                renderPreview();
            } else {
                searchResult.innerHTML = `<p style="color: var(--danger);">>> NO ENCONTRADO "${gameName}". Prueba con el nombre completo en inglés o sin subtítulos.</p>`;
            }
        } catch (err) {
            searchResult.innerHTML = '<p style="color: var(--danger);">>> ERROR DE CONEXIÓN. VERIFICA TU API KEY.</p>';
            console.error(err);
        }
    });

    document.getElementById('carPrev').addEventListener('click', () => { moveCarousel(-1); resetAutoPlay(); });
    document.getElementById('carNext').addEventListener('click', () => { moveCarousel(1); resetAutoPlay(); });
    const hero = document.getElementById('heroCarousel');
    hero.addEventListener('mouseenter', () => clearInterval(carTimer));
    hero.addEventListener('mouseleave', startAutoPlay);
}

/* ===== TEMA (3 MODOS) ===== */
const themes = ['green', 'gray', 'red'];
let currentThemeIndex = 0;

function cycleTheme() {
    currentThemeIndex = (currentThemeIndex + 1) % themes.length;
    const theme = themes[currentThemeIndex];
    document.body.className = theme === 'green' ? '' : `mode-${theme}`;
    localStorage.setItem('theme', theme);
}

function loadTheme() {
    const saved = localStorage.getItem('theme') || 'green';
    currentThemeIndex = themes.indexOf(saved);
    if (currentThemeIndex === -1) currentThemeIndex = 0;
    if (saved !== 'green') document.body.className = `mode-${saved}`;
}

/* ===== EXPORT/IMPORT JSON ===== */
function exportJSON() {
    const data = JSON.stringify(games, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backlog-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

function importJSON(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const imported = JSON.parse(event.target.result);
            if (Array.isArray(imported)) {
                if (confirm(`>> ¿IMPORTAR ${imported.length} JUEGOS? (Se agregarán a los existentes)`)) {
                    games = [...games, ...imported];
                    saveGames();
                    renderGames();
                    renderCarousel();
                    alert('>> IMPORTACIÓN EXITOSA');
                }
            } else {
                alert('>> ERROR: ARCHIVO INVÁLIDO');
            }
        } catch (err) {
            alert('>> ERROR AL LEER EL ARCHIVO');
            console.error(err);
        }
    };
    reader.readAsText(file);
    e.target.value = '';
}

function renderPreview() {
    const g = pendingGame;
    const h = hoursValue(g);
    searchResult.innerHTML = `
        <div class="preview-card">
            <img src="${g.cover}" alt="${g.name}">
            <div class="preview-info">
                <h3>${g.name}</h3>
                <p><strong>PLATAFORMA:</strong> ${g.platform}</p>
                <p><strong>GÉNERO:</strong> ${g.genre}</p>
                <p><strong>HORAS:</strong> ${h ? '~' + h + 'h' : 'SIN DATO'}</p>
            </div>
        </div>
        <div class="preview-actions">
            <button class="btn-confirm" id="btnConfirm">✓ CONFIRMAR Y GUARDAR</button>
            <button class="btn-cancel" id="btnCancel">✕ NO ES, BUSCAR OTRO</button>
        </div>`;
    document.getElementById('btnConfirm').addEventListener('click', () => {
        pendingGame.id = Date.now();
        pendingGame.addedAt = new Date().toISOString();
        games.push(pendingGame);
        saveGames(); renderGames(); renderCarousel();
        modalAdd.style.display = 'none';
        formAddGame.reset(); searchResult.innerHTML = ''; pendingGame = null;
    });
    document.getElementById('btnCancel').addEventListener('click', () => {
        pendingGame = null; searchResult.innerHTML = ''; gameNameInput.focus();
    });
}

function renderAutocomplete(gamesList) {
    autocompleteList.innerHTML = '';
    if (!gamesList || gamesList.length === 0) {
        autocompleteList.innerHTML = '<li class="autocomplete-item disabled">>> SIN SUGERENCIAS (igual puedes buscar abajo)</li>';
        return;
    }
    gamesList.forEach(game => {
        const li = document.createElement('li');
        li.className = 'autocomplete-item';
        const imgUrl = game.background_image || 'https://via.placeholder.com/40/111111/39ff14?text=?';
        const h = game.playtime ? ` · ~${game.playtime}h` : '';
        li.innerHTML = `<img src="${imgUrl}" alt=""> <span>${game.name}${h}</span>`;
        li.addEventListener('click', () => { gameNameInput.value = game.name; autocompleteList.innerHTML = ''; });
        autocompleteList.appendChild(li);
    });
}

async function searchGame(name) {
    const response = await fetch(`${CONFIG.RAWG_BASE_URL}/games?key=${CONFIG.RAWG_API_KEY}&search=${encodeURIComponent(name)}&page_size=1`);
    const data = await response.json();
    return data.results?.[0] || null;
}

function saveGames() { localStorage.setItem('games', JSON.stringify(games)); }

function renderGames() {
    gamesGrid.innerHTML = '';
    let gamesToRender = [...games];
    if (currentTab === 'backlog') {
        gamesToRender = gamesToRender
            .filter(g => g.status !== 'completado')
            .sort((a, b) => (hoursValue(a) ?? 9999) - (hoursValue(b) ?? 9999));
    }
    gamesToRender.forEach(game => {
        const card = document.createElement('div');
        card.className = 'game-card';
        card.innerHTML = `
            <span class="status-badge status-${game.status}">${game.status}</span>
            ${timeChip(game)}
            <img src="${game.cover}" alt="${game.name}" onerror="this.src='https://via.placeholder.com/200x250/111111/39ff14?text=NO+IMAGE'">
            <div class="game-card-info">
                <div class="game-card-title">${game.name}</div>
                <div class="game-card-meta"><div>${game.platform}</div><div>${game.genre}</div></div>
            </div>`;
        card.addEventListener('click', () => showGameDetails(game));
        gamesGrid.appendChild(card);
    });
}

/* ===== CARRUSEL ===== */
function getRecommendedForCarousel() {
    return games.filter(g => g.status !== 'completado')
        .sort((a, b) => (hoursValue(a) ?? 9999) - (hoursValue(b) ?? 9999)).slice(0, 5);
}
function renderCarousel() {
    carouselGames = getRecommendedForCarousel();
    if (carouselGames.length === 0) {
        carouselStage.innerHTML = '<div class="car-empty">>> AÑADE JUEGOS PARA VER RECOMENDADOS AQUÍ</div>';
        carThumbs.innerHTML = ''; carSideTab.textContent = '--'; return;
    }
    carIndex = 0; drawCarousel(); startAutoPlay();
}
function drawCarousel() {
    const g = carouselGames[carIndex];
    const num = String(carIndex + 1).padStart(2, '0');
    carSideTab.textContent = num;
    carouselStage.innerHTML = `
        <div class="car-slide">
            <div class="car-colorblock">
                <span class="car-kicker">RECOMENDADO // EMPIEZA AQUÍ</span>
                <span class="car-index">${num}</span>
                <h2 class="car-title">${g.name}</h2>
                ${carHours(g)}
                <p class="car-meta">${g.platform} • ${g.genre}</p>
                <button class="car-cta" onclick="openTrailer('${g.name.replace(/'/g, "\\'")}')">VER TRÁILER ►</button>
            </div>
            <div class="car-bg"><img src="${g.cover}" alt="${g.name}" onerror="this.src='https://via.placeholder.com/500x340/111111/39ff14?text=NO+IMAGE'"></div>
        </div>`;
    carThumbs.innerHTML = '';
    carouselGames.forEach((cg, i) => {
        const img = document.createElement('img');
        img.src = cg.cover;
        img.className = 'car-thumb' + (i === carIndex ? ' active' : '');
        img.onclick = () => { carIndex = i; drawCarousel(); resetAutoPlay(); };
        carThumbs.appendChild(img);
    });
}
function moveCarousel(dir) { carIndex = (carIndex + dir + carouselGames.length) % carouselGames.length; drawCarousel(); }
function startAutoPlay() { clearInterval(carTimer); if (carouselGames.length > 1) carTimer = setInterval(() => moveCarousel(1), 5000); }
function resetAutoPlay() { startAutoPlay(); }

/* ===== DETALLES ===== */
function showGameDetails(game) {
    const h = hoursValue(game);
    gameDetails.innerHTML = `
        <div class="game-details-header">
            <img src="${game.cover}" alt="${game.name}" onerror="this.src='https://via.placeholder.com/160x220/111111/39ff14?text=NO+IMAGE'">
            <div class="game-details-info">
                <h2>${game.name}</h2>
                <p><strong>PLATAFORMA:</strong> ${game.platform}</p>
                <p><strong>GÉNERO:</strong> ${game.genre}</p>
                <p><strong>ESTADO:</strong>
                    <select id="statusSelect" style="padding:5px 10px;background:var(--bg-dark);border:1px solid var(--text-dim);color:var(--text-main);font-family:'Rajdhani',sans-serif;font-weight:600;cursor:pointer;">
                        <option value="pendiente" ${game.status === 'pendiente' ? 'selected' : ''}>PENDIENTE</option>
                        <option value="jugando" ${game.status === 'jugando' ? 'selected' : ''}>JUGANDO</option>
                        <option value="pausado" ${game.status === 'pausado' ? 'selected' : ''}>PAUSADO</option>
                        <option value="completado" ${game.status === 'completado' ? 'selected' : ''}>COMPLETADO</option>
                    </select>
                </p>
            </div>
        </div>
        ${timeHero(game)}
        <div class="hours-edit">
            <label style="color:var(--text-dim);font-family:'Chakra Petch',sans-serif;font-weight:600;letter-spacing:1px;">AJUSTAR HORAS:</label>
            <input type="number" id="hoursInput" min="1" placeholder="${h ? h : 'ej: 40'}" value="${h || ''}">
            <button class="btn-save" id="saveHours">GUARDAR</button>
        </div>
        <div class="game-details-actions">
            <button class="btn-action" onclick="openTrailer('${game.name.replace(/'/g, "\\'")}')">>> VER TRÁILER</button>
            <button class="btn-action" onclick="openYouTube('${game.name.replace(/'/g, "\\'")}')">>> VER GUÍAS EN YOUTUBE</button>
            <button class="btn-action danger" onclick="deleteGame(${game.id})">>> ELIMINAR ENTRADA</button>
        </div>`;
    
    document.getElementById('statusSelect').addEventListener('change', (e) => {
        game.status = e.target.value; saveGames(); renderGames(); renderCarousel();
    });
    document.getElementById('saveHours').addEventListener('click', () => {
        const val = parseInt(document.getElementById('hoursInput').value);
        game.hours = (val && val > 0) ? val : null;
        saveGames(); renderGames(); renderCarousel(); showGameDetails(game);
    });
    
    modalDetails.style.display = 'block';
}

function openTrailer(gameName) {
    window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(gameName + ' official trailer')}`, '_blank');
}
function openYouTube(gameName) {
    window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(gameName + ' guía walkthrough')}`, '_blank');
}
function deleteGame(id) {
    if (confirm('>> ¿CONFIRMAR ELIMINACIÓN DE ENTRADA?')) {
        games = games.filter(g => g.id !== id);
        saveGames(); renderGames(); renderCarousel(); modalDetails.style.display = 'none';
    }
}