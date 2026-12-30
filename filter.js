// Quoted phrases are kept together; commas and spaces separate other terms.
function normalizeText(value) {
  return value.toLocaleLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}
function parseTerms(input) {
  return (input.match(/"[^"]+"|[^\s,]+/g) || [])
    .map(term => normalizeText(term.replace(/^"|"$/g, '')))
    .filter(Boolean);
}
function matchesTerms(text, all, any, excluded) {
  const value = normalizeText(text);
  return all.every(term => value.includes(term)) &&
    (!any.length || any.some(term => value.includes(term))) &&
    !excluded.some(term => value.includes(term));
}
if (typeof module !== 'undefined') module.exports = { parseTerms, matchesTerms };

// Operators only apply at word boundaries, so names like snap-fit and C++ survive.
function parseSearchQuery(value) {
  const base = [], all = [], excluded = [];
  for (const token of value.match(/[+-]?"[^"]+"|[^\s,]+/g) || []) {
    if (/^[+-][^+\-]/.test(token)) {
      (token[0] === '+' ? all : excluded).push(token.slice(1));
    } else {
      base.push(token);
    }
  }
  if (!base.length || !(all.length || excluded.length)) return null;
  return { keyword: base.join(' '), all: all.join(', '), excluded: excluded.join(', ') };
}
