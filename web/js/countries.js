(function (root) {
  'use strict';

  // ISO 3166-1 alpha-2 region codes. Names come from the platform's CLDR data
  // through Intl.DisplayNames, so Chinese/German/English labels stay consistent
  // with the rest of the app without shipping a hand-maintained translation table.
  const ISO_CODES = Object.freeze([
    'AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AW', 'AX', 'AZ',
    'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ', 'BR', 'BS', 'BT', 'BV', 'BW', 'BY', 'BZ',
    'CA', 'CC', 'CD', 'CF', 'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN', 'CO', 'CR', 'CU', 'CV', 'CW', 'CX', 'CY', 'CZ',
    'DE', 'DJ', 'DK', 'DM', 'DO', 'DZ',
    'EC', 'EE', 'EG', 'EH', 'ER', 'ES', 'ET',
    'FI', 'FJ', 'FK', 'FM', 'FO', 'FR',
    'GA', 'GB', 'GD', 'GE', 'GF', 'GG', 'GH', 'GI', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GR', 'GS', 'GT', 'GU', 'GW', 'GY',
    'HK', 'HM', 'HN', 'HR', 'HT', 'HU',
    'ID', 'IE', 'IL', 'IM', 'IN', 'IO', 'IQ', 'IR', 'IS', 'IT',
    'JE', 'JM', 'JO', 'JP',
    'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KP', 'KR', 'KW', 'KY', 'KZ',
    'LA', 'LB', 'LC', 'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY',
    'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MK', 'ML', 'MM', 'MN', 'MO', 'MP', 'MQ', 'MR', 'MS', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ',
    'NA', 'NC', 'NE', 'NF', 'NG', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU', 'NZ',
    'OM',
    'PA', 'PE', 'PF', 'PG', 'PH', 'PK', 'PL', 'PM', 'PN', 'PR', 'PS', 'PT', 'PW', 'PY',
    'QA',
    'RE', 'RO', 'RS', 'RU', 'RW',
    'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS', 'ST', 'SV', 'SX', 'SY', 'SZ',
    'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO', 'TR', 'TT', 'TV', 'TW', 'TZ',
    'UA', 'UG', 'UM', 'US', 'UY', 'UZ',
    'VA', 'VC', 'VE', 'VG', 'VI', 'VN', 'VU',
    'WF', 'WS',
    'YE', 'YT',
    'ZA', 'ZM', 'ZW',
  ]);

  const ISO_SET = new Set(ISO_CODES);

  // Highlight the countries most likely to be chosen for each interface
  // language. The rest are sorted with Intl.Collator (pinyin for Chinese).
  const ZH_PRIORITY = Object.freeze(['CN', 'SG', 'HK', 'MO', 'TW']);
  const COUNTRY_NAME_OVERRIDES = {
    zh: { HK: '中国香港', MO: '中国澳门', TW: '中国台湾' },
  };
  const DE_PRIORITY = Object.freeze(['DE', 'AT', 'CH', 'BE', 'LI', 'LU']);
  const COMMONWEALTH = new Set([
    'AG', 'AU', 'BS', 'BD', 'BB', 'BZ', 'BW', 'BN', 'CM', 'CA', 'CY', 'DM', 'SZ', 'FJ', 'GA', 'GM',
    'GH', 'GD', 'GY', 'IN', 'JM', 'KE', 'KI', 'LS', 'MW', 'MY', 'MV', 'MT', 'MU', 'MZ', 'NA', 'NR',
    'NZ', 'NG', 'PK', 'PG', 'RW', 'KN', 'LC', 'VC', 'WS', 'SC', 'SL', 'SG', 'SB', 'ZA', 'LK', 'TZ',
    'TG', 'TO', 'TT', 'TV', 'UG', 'GB', 'VU', 'ZM',
  ]);
  // Countries where English has official status but which are not currently
  // Commonwealth members. The Commonwealth group is handled above.
  const OTHER_ENGLISH = new Set(['FM', 'IE', 'LR', 'MH', 'PH', 'PW', 'SD', 'SS', 'ZW']);

  const displayNames = new Map();
  const collators = new Map();
  const reverseNames = new Map();

  function normalizeLocale(locale) {
    const value = String(locale || '').toLowerCase();
    if (value.startsWith('zh')) return 'zh';
    if (value.startsWith('de')) return 'de';
    return 'en';
  }

  function displayNamesFor(locale) {
    const normalized = normalizeLocale(locale);
    if (displayNames.has(normalized)) return displayNames.get(normalized);
    let formatter = null;
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
        formatter = new Intl.DisplayNames([normalized], { type: 'region' });
      }
    } catch (error) {
      formatter = null;
    }
    displayNames.set(normalized, formatter);
    return formatter;
  }

  function collatorFor(locale) {
    const normalized = normalizeLocale(locale);
    if (collators.has(normalized)) return collators.get(normalized);
    const collator = new Intl.Collator(normalized === 'zh' ? 'zh-Hans-CN' : normalized, {
      usage: 'sort',
      sensitivity: 'base',
    });
    collators.set(normalized, collator);
    return collator;
  }

  function normalizeText(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ß/g, 'ss')
      .replace(/[’']/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function nameFor(code, locale) {
    const upper = String(code || '').toUpperCase();
    if (!ISO_SET.has(upper)) return String(code || '');
    const normalized = normalizeLocale(locale);
    const override = COUNTRY_NAME_OVERRIDES[normalized]?.[upper];
    if (override) return override;
    const formatter = displayNamesFor(normalized);
    if (formatter) {
      try {
        const name = formatter.of(upper);
        if (name && name !== upper) return name;
      } catch (error) {
        // Fall through to the ISO code on platforms without region names.
      }
    }
    return upper;
  }

  function priorityRank(code, locale) {
    if (locale === 'zh') {
      const index = ZH_PRIORITY.indexOf(code);
      return index === -1 ? 999 : index;
    }
    if (locale === 'de') {
      const index = DE_PRIORITY.indexOf(code);
      return index === -1 ? 999 : index;
    }
    if (code === 'US') return 0;
    if (COMMONWEALTH.has(code)) return 1;
    if (OTHER_ENGLISH.has(code)) return 2;
    return 999;
  }

  function compareEntries(a, b, locale) {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const byName = collatorFor(locale).compare(a.name, b.name);
    if (byName !== 0) return byName;
    return a.code.localeCompare(b.code);
  }

  function listCountries(locale) {
    const normalized = normalizeLocale(locale);
    return ISO_CODES
      .map((code) => ({
        code,
        name: nameFor(code, normalized),
        priority: priorityRank(code, normalized),
      }))
      .sort((a, b) => compareEntries(a, b, normalized));
  }

  function reverseNameMap() {
    if (reverseNames.size) return reverseNames;
    for (const code of ISO_CODES) {
      reverseNames.set(normalizeText(code), code);
      for (const locale of ['zh', 'en', 'de']) {
        const name = normalizeText(nameFor(code, locale));
        if (name) reverseNames.set(name, code);
      }
    }
    return reverseNames;
  }

  function toCode(value) {
    const text = String(value ?? '').trim();
    if (!text) return '';
    const upper = text.toUpperCase();
    if (ISO_SET.has(upper)) return upper;
    return reverseNameMap().get(normalizeText(text)) || '';
  }

  function displayName(value, locale) {
    const text = String(value ?? '').trim();
    if (!text) return '';
    const code = toCode(text);
    return code ? nameFor(code, locale) : text;
  }

  function searchTerms(code) {
    const terms = [code, nameFor(code, 'zh'), nameFor(code, 'en'), nameFor(code, 'de')]
      .map(normalizeText)
      .filter(Boolean);
    return [...new Set(terms)];
  }

  function matchScore(entry, queryTokens) {
    const terms = searchTerms(entry.code);
    let total = 0;
    for (const token of queryTokens) {
      let best = Infinity;
      for (const term of terms) {
        if (term === token) best = Math.min(best, 0);
        else if (term.startsWith(token)) best = Math.min(best, 1);
        else if (term.split(/[\s-]+/).some((word) => word.startsWith(token))) best = Math.min(best, 2);
        else if (term.includes(token)) best = Math.min(best, 3);
      }
      if (best === Infinity) return Infinity;
      total += best;
    }
    return total;
  }

  function searchCountries(locale, query) {
    const normalized = normalizeLocale(locale);
    const entries = listCountries(normalized);
    const tokens = normalizeText(query).split(' ').filter(Boolean);
    if (!tokens.length) return entries;
    return entries
      .map((entry) => ({ entry, score: matchScore(entry, tokens) }))
      .filter((result) => result.score !== Infinity)
      .sort((a, b) => a.score - b.score || compareEntries(a.entry, b.entry, normalized))
      .map((result) => result.entry);
  }

  const api = {
    ISO_CODES,
    normalizeLocale,
    listCountries,
    searchCountries,
    nameFor,
    toCode,
    displayName,
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RedPandaCountries = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
