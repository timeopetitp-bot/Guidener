async function showGuide() {
    const id = new URLSearchParams(window.location.search).get('id');
    const container = document.getElementById('guide');
    const guide = id ? await getGuide(id) : null;

    if (!guide) {
        container.textContent = 'Guide not found.';
        return;
    }
    document.title = 'Guidener - ' + guide.title;
    renderGuide(guide, container);
}

showGuide();