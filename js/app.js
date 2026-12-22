// UI: loads the cat database, renders the library list + info card, handles routing.
// The planet is home (#/); each cat has its own link: #/cat/<id>
import { createWorld } from './world.js';

const $ = (s) => document.querySelector(s);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const listEl = $('#cat-list');
const infoEl = $('#info');
const countEl = $('#count');
const hintEl = $('.hint');

let cats = [];
let query = '';
let current = null;

try {
  const res = await fetch('data/cats.json');
  if (!res.ok) throw new Error(res.statusText);
  cats = await res.json();
} catch (err) {
  listEl.innerHTML = '<li class="empty">Could not load data/cats.json. Open the site through a local server (see README).</li>';
  throw err;
}

const world = createWorld($('#scene'), cats, {
  labels: $('#labels'),
  onPick: (id) => { location.hash = `#/cat/${id}`; },
  onBack: () => { location.hash = '#/'; },
});

const visible = () => cats.filter((c) => c.name.toLowerCase().includes(query));

function renderList() {
  const items = visible();
  countEl.textContent = `${items.length} cats`;
  listEl.innerHTML = items.length
    ? items.map((c) => `
      <li><a href="#/cat/${esc(c.id)}" class="${c.id === current?.id ? 'active' : ''}">
        <span class="swatch" style="background:${esc(c.look.fur)}"></span>
        <span class="name">${esc(c.name)}</span>
      </a></li>`).join('')
    : '<li class="empty">No cats match that search.</li>';
}

function renderInfo(c) {
  const stat = (label, value) => (value ? `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>` : '');
  infoEl.innerHTML = `
    <button class="close" data-close aria-label="Back to the planet"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2 8 8M8 2 2 8"/></svg></button>
    <h2>${esc(c.name)}</h2>
    <dl class="stats">
      ${stat('Origin', c.origin)}
      ${stat('Lifespan', c.lifespan)}
      ${stat('Weight', c.weight)}
    </dl>
    ${c.placeNote ? `<p class="note">${esc(c.placeNote)}</p>` : ''}
    <ul class="tags">${(c.temperament || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    <p class="about">${esc(c.about)}</p>
    ${c.funFact ? `<p class="fact"><b>Fun fact:</b> ${esc(c.funFact)}</p>` : ''}
    <div class="actions">
      <button data-step="-1" aria-label="Previous cat">◀ Prev</button>
      <button class="pet" data-pet>Pet ♥</button>
      <button data-step="1" aria-label="Next cat">Next ▶</button>
    </div>`;
  infoEl.hidden = false;
}

function route() {
  const id = location.hash.match(/^#\/cat\/([\w-]+)/)?.[1];
  const c = cats.find((x) => x.id === id);
  if (c) {
    if (c === current) return;
    current = c;
    world.focus(c.id);
    document.title = `${c.name} · Feline`;
    renderInfo(c);
    hintEl.textContent = 'drag to look around · click the cat to pet it · esc for the planet';
  } else {
    current = null;
    world.unfocus();
    document.title = 'Feline';
    infoEl.hidden = true;
    hintEl.textContent = 'drag to spin the planet · scroll to zoom · click a cat';
  }
  renderList();
  listEl.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}

function step(d) {
  const items = visible();
  if (!items.length) return;
  const i = items.findIndex((c) => c.id === current?.id);
  const next = items[(i + d + items.length) % items.length];
  location.hash = `#/cat/${next.id}`;
}

$('#search').addEventListener('input', (e) => {
  query = e.target.value.trim().toLowerCase();
  renderList();
});

infoEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.step) step(Number(btn.dataset.step));
  if ('pet' in btn.dataset) world.hop();
  if ('close' in btn.dataset) location.hash = '#/';
});

addEventListener('keydown', (e) => {
  if (e.target.matches('input')) return;
  if (e.key === 'Escape') location.hash = '#/';
  if (!current) return;
  if (e.key === ' ' && e.target.matches('button, a')) return;
  if (e.key === 'ArrowRight') step(1);
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === ' ') { e.preventDefault(); world.hop(); }
});

addEventListener('hashchange', route);
route();
