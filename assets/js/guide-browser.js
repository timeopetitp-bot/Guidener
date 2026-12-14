const root = document.getElementById('guideBrowser');

// Une carte de guide : icône + titre seulement
function createGuideCard(guide) {
    const card = document.createElement('a');
    card.className = 'guide-card';
    card.href = 'view.html?id=' + encodeURIComponent(guide.id);

    const icon = document.createElement('i');
    icon.className = 'fas ' + guide.icon;   // sûr : l'icône a été validée par normalizeGuide

    const title = document.createElement('span');
    title.textContent = guide.title;

    card.append(icon, title);
    return card;
}

// Niveau 1 : la grille des jeux
async function showGames() {
    const games = await listGames();
    if (games.length === 0) {
        root.textContent = 'No guides yet.';
        return;
    }
    const grid = document.createElement('div');
    grid.className = 'game-grid';

    games.forEach(game => {
        const card = document.createElement('a');
        card.className = 'game-card';
        card.href = 'guide.html?game=' + encodeURIComponent(game.slug);

        const name = document.createElement('strong');
        name.textContent = game.name;
        const count = document.createElement('span');
        count.textContent = game.count + (game.count > 1 ? ' guides' : ' guide');

        card.append(name, count);
        grid.appendChild(card);
    });
    root.appendChild(grid);
}

// Niveau 2 : les guides d'un jeu, rangés par type
async function showGame(slug) {
    const guides = await listGuidesByGame(slug);
    if (guides.length === 0) {
        root.textContent = 'No guides for this game.';
        return;
    }
    document.getElementById('pageTitle').textContent = guides[0].game.name;

    const back = document.createElement('a');
    back.href = 'guide.html';
    back.textContent = '← All games';
    root.appendChild(back);

    // Regroupement par type : une Map { slug du type -> { name, guides } }
    const groups = new Map();
    guides.forEach(g => {
        if (!groups.has(g.category.slug)) {
            groups.set(g.category.slug, { name: g.category.name, guides: [] });
        }
        groups.get(g.category.slug).guides.push(g);
    });

    [...groups.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .forEach(group => {
            const heading = document.createElement('h2');
            heading.className = 'category-title';
            heading.textContent = group.name;

            const list = document.createElement('div');
            list.className = 'guide-grid';
            group.guides.forEach(g => list.appendChild(createGuideCard(g)));

            root.append(heading, list);
        });
}

// Quel niveau afficher ? On regarde s'il y a ?game=... dans l'adresse.
const gameSlug = new URLSearchParams(window.location.search).get('game');
if (gameSlug) {
    showGame(gameSlug);
} else {
    showGames();
}