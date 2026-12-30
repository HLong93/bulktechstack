function words(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];
}

// One edit or adjacent transposition, but never fuzzy-match a price or limit.
function near(term: string, word: string) {
  if (term.length < 4 || Math.abs(term.length - word.length) > 1 || /\p{N}/u.test(term + word)) return false;
  let i = 0;
  while (i < term.length && term[i] === word[i]) i++;
  if (term.length < word.length) return term.slice(i) === word.slice(i + 1);
  if (term.length > word.length) return term.slice(i + 1) === word.slice(i);
  return term.slice(i + 1) === word.slice(i + 1) ||
    (term[i] === word[i + 1] && term[i + 1] === word[i] && term.slice(i + 2) === word.slice(i + 2));
}

export function indexArticle(category: string, text: string) {
  const vocabulary = [...new Set(words(`${category} ${text}`))];
  return (filter: string, query: string) => {
    if (filter !== 'All' && filter !== category) return false;
    const terms = words(query);
    if (!terms.length) return !query.trim();
    return terms.every(term => vocabulary.some(word => word.startsWith(term) ||
      (term.length >= 3 && word.includes(term)) || near(term, word)));
  };
}
