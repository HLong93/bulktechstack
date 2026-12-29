import './theme';
import { indexArticle } from './helpSearch';

const search = document.querySelector<HTMLInputElement>('#help-search')!;
const filters = document.querySelectorAll<HTMLButtonElement>('[data-filter]');
const articles = Array.from(document.querySelectorAll<HTMLDetailsElement>('details[data-category]'), element => ({
  element,
  matches: indexArticle(element.dataset.category!, Array.from(element.children, child => child.textContent).join(' ')),
}));
let category = 'All';

function showResults(filter: string) {
  category = filter;
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  let count = 0;
  for (const { element, matches } of articles) {
    element.hidden = !matches(filter, search.value);
    if (element.hidden) element.open = false;
    else count++;
  }
  document.getElementById('help-count')!.textContent = `${count} ${count === 1 ? 'article' : 'articles'}`;
  document.getElementById('help-empty')!.hidden = count !== 0;
}

function openFragment() {
  const target = articles.find(({ element }) => '#' + element.id === location.hash);
  if (!target) return;
  search.value = '';
  showResults('All');
  target.element.open = true;
  target.element.scrollIntoView({ block: 'start' });
}

for (const { element } of articles) {
  element.addEventListener('toggle', () => {
    if (element.open) history.replaceState(history.state, '', '#' + element.id);
    else if (location.hash === '#' + element.id) history.replaceState(history.state, '', location.pathname + location.search);
  });
}
search.addEventListener('input', () => showResults(category));
for (const button of filters) button.addEventListener('click', () => showResults(button.dataset.filter!));
document.getElementById('help-reset')!.addEventListener('click', () => {
  search.value = '';
  showResults('All');
  search.focus();
});
document.getElementById('help-controls')!.hidden = false;
window.addEventListener('hashchange', openFragment);
openFragment();
