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
