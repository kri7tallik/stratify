document.querySelectorAll('[data-go]').forEach((b) =>
  b.addEventListener('click', () => history.pushState(null, '', b.dataset.go)),
);
const modal = document.getElementById('acceptModal');
document.getElementById('fireAccept').addEventListener('click', () => (modal.style.display = 'grid'));
document.getElementById('acceptBtn').addEventListener('click', () => (modal.style.display = 'none'));
document.getElementById('fireConnect').addEventListener('click', () => {
  document.getElementById('connectText').textContent = 'connect 185.21.44.7:27015; password pulse123';
});
