const CITY_ALIAS_GROUPS = [
  ['bhubaneswar', 'bhubaneshwar', 'bbsr'],
  ['brahmapur', 'berhampur'],
  ['bengaluru', 'bangalore'],
  ['mumbai', 'bombay'],
  ['chennai', 'madras'],
  ['kolkata', 'calcutta'],
  ['kochi', 'cochin'],
  ['pune', 'poona'],
  ['thiruvananthapuram', 'trivandrum'],
  ['vadodara', 'baroda'],
  ['varanasi', 'banaras', 'benares'],
  ['gurugram', 'gurgaon'],
  ['prayagraj', 'allahabad'],
  ['mysuru', 'mysore'],
  ['mangaluru', 'mangalore'],
  ['visakhapatnam', 'vishakhapatnam', 'vizag'],
];

const ALIAS_TO_CANONICAL = new Map();
const CANONICAL_TO_ALIASES = new Map();

for (const group of CITY_ALIAS_GROUPS) {
  const canonical = group[0];
  CANONICAL_TO_ALIASES.set(canonical, group);
  for (const alias of group) {
    ALIAS_TO_CANONICAL.set(alias, canonical);
  }
}

function stripCityAdminSuffixes(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/\b(municipal\s+corporation|municipality|district|city|urban|metropolitan)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCitySlug(raw) {
  const cleaned = stripCityAdminSuffixes(raw);
  if (!cleaned) return '';
  if (ALIAS_TO_CANONICAL.has(cleaned)) {
    return ALIAS_TO_CANONICAL.get(cleaned);
  }
  for (const [alias, canonical] of ALIAS_TO_CANONICAL.entries()) {
    if (cleaned.includes(alias)) {
      return canonical;
    }
  }
  return cleaned;
}

function toTitleCase(str) {
  return str.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function canonicalCityName(raw) {
  const slug = normalizeCitySlug(raw);
  if (!slug) return raw ? String(raw).trim() : '';
  return toTitleCase(slug);
}

function getCityAliases(raw) {
  const slug = normalizeCitySlug(raw);
  if (!slug) return [];
  return CANONICAL_TO_ALIASES.get(slug) || [slug];
}

function buildCityRegex(raw) {
  const aliases = getCityAliases(raw);
  if (aliases.length === 0) return null;
  const pattern = aliases
    .map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  return new RegExp(`^(${pattern})`, 'i');
}

module.exports = {
  normalizeCitySlug,
  canonicalCityName,
  getCityAliases,
  buildCityRegex,
};
