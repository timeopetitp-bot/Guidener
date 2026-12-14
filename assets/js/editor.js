let guide;   // l'état : le guide en cours d'édition
let knownGames = [];        // jeux déjà utilisés par d'autres guides
let knownCategories = [];   // types déjà utilisés

function newGuide() {
    return {
        id: crypto.randomUUID(),
        title: '',
        game: { name: '', slug: '' },
        category: { name: '', slug: '' },
        icon: 'fa-book',
        theme: {
            background: '#1a1d24',
            backgroundImage: '',
            textColor: '#e6e8ec',
            accentColor: '#b3262e',
            fontSize: 16
        },
        blocks: []
    };
}

// Modèles des blocs que l'on peut ajouter
const BLOCK_FACTORIES = {
    heading: () => ({ type: 'heading', text: 'New heading', color: '', size: 28 }),
    text: () => ({ type: 'text', text: '', color: '', size: 16 }),
    image: () => ({ type: 'image', url: '', caption: '', width: 100 }),
    tierlist: () => ({
        type: 'tierlist',
        tiers: [
            { label: 'S', color: '#ff7f7f', items: [] },
            { label: 'A', color: '#ffbf7f', items: [] },
            { label: 'B', color: '#ffdf7f', items: [] }
        ]
    })
};

/* ---------- Petits constructeurs d'éléments ---------- */

// Crée "label + champ". onInput reçoit la valeur à chaque frappe.
function field(labelText, type, value, onInput, attrs) {
    const wrap = document.createElement('label');
    wrap.className = 'editor-field';
    wrap.textContent = labelText;

    const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') input.type = type;
    // min/max doivent être posés AVANT la valeur (sinon un range peut la "corriger")
    if (attrs) Object.entries(attrs).forEach(([k, v]) => input.setAttribute(k, v));
    input.value = value ?? '';

    input.addEventListener('input', () => {
        onInput(input.value);
        updatePreview();   // pas de renderEditor() ici : on perdrait le focus du champ
    });
    wrap.appendChild(input);
    return wrap;
}

function smallButton(text, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-small';
    btn.textContent = text;
    btn.addEventListener('click', onClick);
    return btn;
}

// Transforme le texte tapé en { name, slug }.
// Si le slug existe déjà (ex. "elden ring" vs "Elden Ring"), on réutilise
// le nom d'origine pour ne pas créer de doublon.
function makeRef(name, known) {
    const clean = name.trim();
    const slug = slugify(clean);
    const existing = known.find(k => k.slug === slug);
    return existing
        ? { name: existing.name, slug: existing.slug }
        : { name: clean, slug };
}

// Liste déroulante (<select>) : options = { valeur: 'Texte affiché' }
function selectField(labelText, options, value, onChange) {
    const wrap = document.createElement('label');
    wrap.className = 'editor-field';
    wrap.textContent = labelText;

    const select = document.createElement('select');
    Object.entries(options).forEach(([key, text]) => {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = text;
        select.appendChild(option);
    });
    select.value = value;
    select.addEventListener('change', () => {
        onChange(select.value);
        updatePreview();
    });
    wrap.appendChild(select);
    return wrap;
}

// Remplit un <datalist> (la liste de suggestions d'un champ texte)
function fillDatalist(id, refs) {
    const list = document.getElementById(id);
    list.replaceChildren();
    refs.forEach(ref => {
        const option = document.createElement('option');
        option.value = ref.name;
        list.appendChild(option);
    });
}

async function refreshKnown() {
    knownGames = await listGames();
    knownCategories = await listCategories();
    fillDatalist('gamesList', knownGames);
    fillDatalist('categoriesList', knownCategories);
}

function sectionTitle(text) {
    const h = document.createElement('h3');
    h.className = 'editor-section';
    h.textContent = text;
    return h;
}

/* ---------- Actions sur les blocs ---------- */

function refresh() {
    renderEditor();    // reconstruit le panneau (changement de structure)
    updatePreview();
}

function addBlock(type) {
    guide.blocks.push(BLOCK_FACTORIES[type]());
    refresh();
}

function removeBlock(index) {
    guide.blocks.splice(index, 1);
    refresh();
}

function moveBlock(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= guide.blocks.length) return;
    // Échange de deux éléments (destructuration)
    [guide.blocks[index], guide.blocks[target]] = [guide.blocks[target], guide.blocks[index]];
    refresh();
}

/* ---------- Cartes de blocs ---------- */

function tierCard(block, tier, tierIndex) {
    const box = document.createElement('div');
    box.className = 'block-card';

    const head = document.createElement('div');
    head.className = 'block-head';
    const title = document.createElement('strong');
    title.textContent = 'Tier ' + (tier.label || '?');
    head.append(title, smallButton('✕', () => {
        block.tiers.splice(tierIndex, 1);
        refresh();
    }));
    box.appendChild(head);

    box.appendChild(field('Label', 'text', tier.label, v => tier.label = v));
    box.appendChild(field('Color', 'color', tier.color, v => tier.color = v));
    box.appendChild(field('Items (one per line)', 'textarea', tier.items.join('\n'),
        v => tier.items = v.split('\n').map(s => s.trim()).filter(Boolean)));
    return box;
}

function blockCard(block, index) {
    const card = document.createElement('div');
    card.className = 'block-card';

    const head = document.createElement('div');
    head.className = 'block-head';
    const title = document.createElement('strong');
    title.textContent = block.type;
    head.append(
        title,
        smallButton('↑', () => moveBlock(index, -1)),
        smallButton('↓', () => moveBlock(index, 1)),
        smallButton('✕', () => removeBlock(index))
    );
    card.appendChild(head);

    if (block.type === 'heading' || block.type === 'text') {
        card.appendChild(field('Text', block.type === 'text' ? 'textarea' : 'text',
            block.text, v => block.text = v, { 'data-block-text': index }));
        card.appendChild(field('Color', 'color', block.color || '#e6e8ec', v => block.color = v));
        card.appendChild(field('Size (px)', 'number', block.size,
            v => block.size = Number(v) || undefined, { min: 8, max: 80 }));
    }

    if (block.type === 'image') {
        if (block.url.startsWith('data:')) {
            const note = document.createElement('p');
            note.className = 'editor-note';
            note.textContent = 'Pasted image (stored inside this guide).';
            card.appendChild(note);
        } else {
            card.appendChild(field('Image URL (https://...)', 'text', block.url, v => block.url = v));
        }
        card.appendChild(field('Caption', 'text', block.caption, v => block.caption = v));
        card.appendChild(field('Width (%)', 'range', block.width,
            v => block.width = Number(v), { min: 10, max: 100 }));
    }

    if (block.type === 'tierlist') {
        block.tiers.forEach((tier, i) => card.appendChild(tierCard(block, tier, i)));
        card.appendChild(smallButton('+ Add tier', () => {
            block.tiers.push({ label: 'New', color: '#9aa0ab', items: [] });
            refresh();
        }));
    }
    return card;
}

/* ---------- Panneau complet ---------- */

function renderEditor() {
    const panel = document.getElementById('editorPanel');
    panel.replaceChildren();

    panel.appendChild(field('Title', 'text', guide.title, v => guide.title = v,
        { 'data-guide-title': '' }));
    panel.appendChild(field('Game (pick one or type a new one)', 'text', guide.game.name,
        v => guide.game = makeRef(v, knownGames),
        { list: 'gamesList', autocomplete: 'off' }));
    panel.appendChild(field('Guide type (pick one or type a new one)', 'text', guide.category.name,
        v => guide.category = makeRef(v, knownCategories),
        { list: 'categoriesList', autocomplete: 'off' }));
    panel.appendChild(selectField('Icon', GUIDE_ICONS, guide.icon, v => guide.icon = v));
    panel.appendChild(field('Game', 'text', guide.game, v => guide.game = v));
    panel.appendChild(field('Background color', 'color', guide.theme.background,
        v => guide.theme.background = v));
    panel.appendChild(field('Background image URL', 'text', guide.theme.backgroundImage,
        v => guide.theme.backgroundImage = v));
    panel.appendChild(field('Text color', 'color', guide.theme.textColor,
        v => guide.theme.textColor = v));
    panel.appendChild(field('Accent color', 'color', guide.theme.accentColor,
        v => guide.theme.accentColor = v));
    panel.appendChild(field('Base font size (px)', 'number', guide.theme.fontSize,
        v => guide.theme.fontSize = Number(v) || 16, { min: 12, max: 28 }));

    panel.appendChild(sectionTitle('Content'));
    guide.blocks.forEach((block, i) => panel.appendChild(blockCard(block, i)));

    const bar = document.createElement('div');
    bar.className = 'add-bar';
    bar.append(
        smallButton('+ Heading', () => addBlock('heading')),
        smallButton('+ Text', () => addBlock('text')),
        smallButton('+ Image', () => addBlock('image')),
        smallButton('+ Tier list', () => addBlock('tierlist'))
    );
    panel.appendChild(bar);
}

function updatePreview() {
    renderGuide(guide, document.getElementById('preview'), { editable: true });
}

async function onSave() {
    if (!guide.title.trim() || !guide.game.slug || !guide.category.slug) {
        setStatus('Please fill in the title, the game and the guide type (use letters or numbers).');
        return;
    }
    try {
        await saveGuide(guide);
    } catch (error) {
        // En général : le localStorage est plein (environ 5 Mo)
        setStatus('Could not save: storage is full. Remove or shrink some images.');
        return;
    }
    await refreshKnown();
    history.replaceState(null, '', '?id=' + encodeURIComponent(guide.id));

    const status = document.getElementById('status');
    status.replaceChildren();
    status.append('Saved! ');
    const link = document.createElement('a');
    link.href = 'view.html?id=' + encodeURIComponent(guide.id);
    link.textContent = 'View guide';
    status.appendChild(link);
}

function setStatus(message) {
    const status = document.getElementById('status');
    status.replaceChildren();
    status.textContent = message;
}

// Met à jour un champ du panneau SANS redessiner l'aperçu
function syncField(selector, value) {
    const input = document.querySelector('#editorPanel ' + selector);
    if (input) input.value = value;   // changer .value par code ne déclenche pas d'événement "input"
}

function getImageFiles(fileList) {
    return [...fileList].filter(file => file.type.startsWith('image/'));
}

// Insère les images juste après le bloc qui contient "target" (ou à la fin)
async function insertImagesAfter(target, files) {
    const blockEl = target.closest ? target.closest('[data-index]') : null;
    let position = blockEl ? Number(blockEl.dataset.index) + 1 : guide.blocks.length;

    try {
        for (const file of files) {
            const url = await uploadImage(file);
            guide.blocks.splice(position, 0, { type: 'image', url, caption: '', width: 100 });
            position++;
        }
    } catch (error) {
        setStatus(error.message);
    }
    refresh();
}

// Les écouteurs sont posés UNE SEULE FOIS sur le conteneur de l'aperçu.
// Ses enfants sont recréés à chaque rendu, mais le conteneur lui-même reste :
// c'est la "délégation d'événements" (les événements remontent jusqu'à lui).
function setupPreviewEditing() {
    const preview = document.getElementById('preview');
    preview.tabIndex = 0;   // le conteneur peut recevoir le focus : on peut coller en cliquant dans le vide

    // 1) Frappe dans un titre ou un texte
    preview.addEventListener('input', (event) => {
        const el = event.target;
        if (!el.isContentEditable) return;

        if (el.dataset.role === 'title') {
            guide.title = el.innerText.replace(/\n/g, ' ');
            syncField('[data-guide-title]', guide.title);
            return;
        }
        const block = guide.blocks[Number(el.dataset.index)];
        if (!block) return;
        block.text = block.type === 'heading' ? el.innerText.replace(/\n/g, ' ') : el.innerText;
        syncField('[data-block-text="' + el.dataset.index + '"]', block.text);
    });

    // 2) Un titre tient sur une seule ligne : on bloque la touche Entrée
    preview.addEventListener('keydown', (event) => {
        const tag = event.target.tagName;
        if (event.key === 'Enter' && (tag === 'H1' || tag === 'H2')) {
            event.preventDefault();
        }
    });

    // 3) Collage : image(s) ou texte brut
    preview.addEventListener('paste', async (event) => {
        const files = getImageFiles(event.clipboardData.files);
        if (files.length > 0) {
            event.preventDefault();
            await insertImagesAfter(event.target, files);
            return;
        }
        if (event.target.isContentEditable) {
            event.preventDefault();
            const text = event.clipboardData.getData('text/plain');
            document.execCommand('insertText', false, text);   // insère le texte en gardant Ctrl+Z
        }
    });

    // 4) Glisser-déposer un fichier image sur l'aperçu
    preview.addEventListener('dragover', (event) => {
        // Sans preventDefault, le navigateur interdit le "drop".
        // On ne le fait que pour des fichiers, pour ne pas gêner le déplacement de texte.
        if (event.dataTransfer.types.includes('Files')) event.preventDefault();
    });
    preview.addEventListener('drop', async (event) => {
        const files = getImageFiles(event.dataTransfer.files);
        if (files.length === 0) return;
        event.preventDefault();
        await insertImagesAfter(event.target, files);
    });
}

async function initEditor() {
    const id = new URLSearchParams(window.location.search).get('id');
    guide = (id && await getGuide(id)) || newGuide();
    await refreshKnown();
    renderEditor();
    updatePreview();
    setupPreviewEditing();
    document.getElementById('saveBtn').addEventListener('click', onSave);
}

initEditor();