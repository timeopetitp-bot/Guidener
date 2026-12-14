// N'accepte que les URL http(s). Bloque par exemple "javascript:..."
function safeUrl(value) {
    // Image collée : data URL d'un format bitmap uniquement, en base64
    if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value)) {
        return value;
    }
    try {
        const url = new URL(value);
        return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : '';
    } catch {
        return '';
    }
}

function createTierList(block) {
    const wrapper = document.createElement('div');
    wrapper.className = 'tierlist';

    block.tiers.forEach(tier => {
        const row = document.createElement('div');
        row.className = 'tier-row';

        const label = document.createElement('div');
        label.className = 'tier-label';
        label.textContent = tier.label;
        label.style.background = tier.color;

        const items = document.createElement('div');
        items.className = 'tier-items';
        tier.items.forEach(name => {
            const chip = document.createElement('span');
            chip.className = 'tier-item';
            chip.textContent = name;   // textContent = sécurisé, contrairement à innerHTML
            items.appendChild(chip);
        });

        row.append(label, items);
        wrapper.appendChild(row);
    });
    return wrapper;
}

function createBlockElement(block) {
    let el;

    if (block.type === 'heading') {
        el = document.createElement('h2');
        el.textContent = block.text;
    } else if (block.type === 'text') {
        el = document.createElement('p');
        el.textContent = block.text;
        el.style.whiteSpace = 'pre-wrap';   // conserve les retours à la ligne
    } else if (block.type === 'image') {
        el = document.createElement('figure');
        const img = document.createElement('img');
        img.src = safeUrl(block.url);
        img.alt = block.caption || '';
        img.style.width = (block.width || 100) + '%';
        el.appendChild(img);
        if (block.caption) {
            const caption = document.createElement('figcaption');
            caption.textContent = block.caption;
            el.appendChild(caption);
        }
    } else if (block.type === 'tierlist') {
        el = createTierList(block);
    } else {
        return null;   // type inconnu : on l'ignore
    }

    if (block.color) el.style.color = block.color;
    if (block.size) el.style.fontSize = block.size + 'px';
    return el;
}

// Rend un élément modifiable en texte brut (pas de gras/couleurs collés par accident)
function makeEditable(el) {
    try {
        el.contentEditable = 'plaintext-only';
    } catch {
        el.contentEditable = 'true';   // vieux navigateurs : le collage sera nettoyé par editor.js
    }
}

function makeBlockEditable(el, block) {
    if (block.type === 'heading' || block.type === 'text') {
        makeEditable(el);
    } else {
        el.tabIndex = 0;   // image / tier list : peut être sélectionné, donc on peut coller APRÈS lui
    }
}

function renderGuide(guide, container, options = {}) {
    container.replaceChildren();
    const theme = guide.theme || {};

    container.style.backgroundColor = theme.background || '';
    const bgUrl = safeUrl(theme.backgroundImage);
    container.style.backgroundImage = bgUrl ? `url("${bgUrl}")` : '';
    container.style.color = theme.textColor || '';
    container.style.fontSize = (theme.fontSize || 16) + 'px';
    container.style.setProperty('--guide-accent', theme.accentColor || '#b3262e');

    if (guide.game && guide.game.name) {
        const meta = document.createElement('p');
        meta.className = 'guide-meta';
        meta.textContent = guide.game.name +
            (guide.category && guide.category.name ? ' · ' + guide.category.name : '');
        container.appendChild(meta);
    }

    const title = document.createElement('h1');
    // En mode édition, un titre vide reste vide (un texte grisé s'affiche via le CSS)
    title.textContent = guide.title || (options.editable ? '' : 'Untitled guide');
    if (options.editable) {
        title.dataset.role = 'title';   // pour reconnaître le titre dans editor.js
        makeEditable(title);
    }
    container.appendChild(title);

    guide.blocks.forEach((block, index) => {
        const el = createBlockElement(block);
        if (!el) return;
        el.dataset.index = index;   // "je suis le bloc n° index" : sert à retrouver le bloc
        if (options.editable) makeBlockEditable(el, block);
        container.appendChild(el);
    });
}

const title = document.createElement('h1');
title.textContent = guide.title || 'Untitled guide';
container.appendChild(title);

guide.blocks.forEach(block => {
    const el = createBlockElement(block);
    if (el) container.appendChild(el);
});
