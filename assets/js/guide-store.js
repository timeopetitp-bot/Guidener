const STORAGE_KEY = 'guidener_guides';

// Icônes proposées dans l'éditeur (clé = classe Font Awesome, valeur = nom affiché)
const GUIDE_ICONS = {
    'fa-book': 'Book',
    'fa-gamepad': 'Gamepad',
    'fa-chess': 'Chess',
    'fa-users': 'Units',
    'fa-shield-alt': 'Shield',
    'fa-skull': 'Skull',
    'fa-star': 'Star',
    'fa-fire': 'Fire',
    'fa-map': 'Map',
    'fa-hammer': 'Hammer',
    'fa-dragon': 'Dragon',
    'fa-hat-wizard': 'Wizard'
};

// "Elden Ring !" -> "elden-ring"
function slugify(text) {
    return text
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // retire les accents
        .replace(/[^a-z0-9]+/g, '-')                        // tout le reste devient un tiret
        .replace(/^-+|-+$/g, '');                           // pas de tiret au début/à la fin
}

// Met un guide (même ancien) au format actuel : c'est une "migration".
function normalizeGuide(raw) {
    const guide = { ...raw };

    // Ancien format : "game" était une simple chaîne de caractères
    if (typeof guide.game === 'string') {
        guide.game = { name: guide.game, slug: slugify(guide.game) };
    }
    if (!guide.game || !guide.game.slug) {
        guide.game = { name: 'Other', slug: 'other' };
    }
    if (!guide.category || !guide.category.slug) {
        guide.category = { name: 'General', slug: 'general' };
    }
    // Liste blanche : on n'accepte qu'une icône connue
    if (!GUIDE_ICONS[guide.icon]) {
        guide.icon = 'fa-book';
    }
    return guide;
}

function readAll() {
    try {
        const guides = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        return guides.map(normalizeGuide);
    } catch {
        return [];
    }
}

function writeAll(guides) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(guides));
}

// Liste les jeux (ou les types) distincts, avec le nombre de guides de chacun.
// key vaut 'game' ou 'category'.
function distinctRefs(guides, key) {
    const map = new Map();
    guides.forEach(g => {
        const ref = g[key];
        if (!ref.slug) return;
        const entry = map.get(ref.slug) || { name: ref.name, slug: ref.slug, count: 0 };
        entry.count++;
        map.set(ref.slug, entry);
    });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Fonctions "async" : avec Supabase, seul l'intérieur changera.
async function listGuides() {
    return readAll();
}

async function listGames() {
    return distinctRefs(readAll(), 'game');
}

async function listCategories() {
    return distinctRefs(readAll(), 'category');
}

async function listGuidesByGame(gameSlug) {
    return readAll().filter(g => g.game.slug === gameSlug);
}

async function getGuide(id) {
    return readAll().find(g => g.id === id) || null;
}

async function saveGuide(guide) {
    const guides = readAll();
    const index = guides.findIndex(g => g.id === guide.id);
    guide.updatedAt = new Date().toISOString();
    if (index === -1) {
        guides.push(guide);
    } else {
        guides[index] = guide;
    }
    writeAll(guides);
    return guide;
}

async function deleteGuide(id) {
    writeAll(readAll().filter(g => g.id !== id));
}

const MAX_IMAGE_WIDTH = 1200;

// Transforme un File en élément <img> chargé en mémoire
function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);   // adresse temporaire vers le fichier
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);            // libère la mémoire
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('This file is not a valid image.'));
        };
        img.src = url;
    });
}

// Réduit l'image puis renvoie une data URL.
// Avec Supabase : on enverra le fichier au stockage et on renverra son URL.
async function uploadImage(file) {
    // Seuls les formats "bitmap" sont acceptés (pas de SVG : il peut contenir du code)
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
        throw new Error('Only PNG, JPEG, WebP and GIF images are supported.');
    }
    const img = await loadImage(file);

    const scale = Math.min(1, MAX_IMAGE_WIDTH / img.width);   // jamais d'agrandissement
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

    // WebP est léger et garde la transparence. Si le navigateur ne sait pas
    // l'encoder, il renvoie du PNG : dans ce cas on se rabat sur du JPEG.
    const webp = canvas.toDataURL('image/webp', 0.85);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
}