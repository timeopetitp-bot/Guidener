
const toggle = document.getElementById('sidebarToggle');

// Restaure l'état précédent
if (localStorage.getItem('sidebarCollapsed') === 'true') {
    document.body.classList.add('sidebar-collapsed');
}

toggle.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('sidebar-collapsed');
    localStorage.setItem('sidebarCollapsed', collapsed);
});

// Marque comme "active" le lien qui correspond à la page en cours
function normalize(path) {
    return path.endsWith('/') ? path + 'index.html' : path;
}

const currentPath = normalize(window.location.pathname);

document.querySelectorAll('.sidebar .nav-link').forEach(link => {
    const linkPath = normalize(new URL(link.href).pathname);
    link.classList.toggle('active', linkPath === currentPath);
});