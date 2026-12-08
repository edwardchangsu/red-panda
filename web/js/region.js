(function (root) {
  'use strict';

  // Display preferences live in the client. The defaults follow the system, but
  // every choice can be overridden from Settings → Language & region.
  const DATE_FORMATS = ['locale', 'system', 'ymd', 'dmy', 'mdy'];
  const TIME_FORMATS = ['24h', '12h'];
  const CURRENCIES = ['CNY', 'EUR', 'USD', 'CHF'];
  const SEPARATORS = [',', '.'];
  const FOLLOW_SYSTEM = 'system';

  const LOCALE_DEFAULTS = {
    zh: { dateFormat: 'locale', timeFormat: '24h', currency: 'CNY', groupSeparator: ',', decimalSeparator: '.' },
    en: { dateFormat: 'locale', timeFormat: '24h', currency: 'USD', groupSeparator: ',', decimalSeparator: '.' },
    de: { dateFormat: 'locale', timeFormat: '24h', currency: 'EUR', groupSeparator: '.', decimalSeparator: ',' },
  };

  const CURRENCY_META = {
    CNY: { symbol: '¥', suffix: false },
    EUR: { symbol: '€', suffix: true },
    USD: { symbol: '$', suffix: false },
    CHF: { symbol: 'CHF', suffix: false },
  };

  function defaultsForLocale(locale) {
    return { ...(LOCALE_DEFAULTS[locale] || LOCALE_DEFAULTS.en) };
  }

  function systemLocaleTag(locale = 'en') {
    const nav = (typeof globalThis !== 'undefined' && globalThis.navigator) || {};
    const candidates = [];
    if (Array.isArray(nav.languages)) candidates.push(...nav.languages);
    if (nav.language) candidates.push(nav.language);
    try {
      candidates.push(new Intl.DateTimeFormat().resolvedOptions().locale);
    } catch (error) {
      // Keep the caller-provided locale as a fallback.
    }
    candidates.push(locale || 'en');
    return candidates.find((value) => typeof value === 'string' && value.trim())?.trim() || 'en';
  }

  function languageOfLocale(tag) {
    return String(tag || '').split(/[-_]/)[0].toLowerCase();
  }

  function regionOfLocale(tag) {
    const parts = String(tag || '').split(/[-_]/);
    return (parts.length > 1 ? parts[1] : '').toUpperCase();
  }

  function systemTimeFormat(tag) {
    try {
      return new Intl.DateTimeFormat(tag, { hour: 'numeric' }).resolvedOptions().hour12 ? '12h' : '24h';
    } catch (error) {
      return '24h';
    }
  }

  function systemCurrency(tag, fallbackLocale) {
    const region = regionOfLocale(tag);
    const language = languageOfLocale(tag);
    if (region === 'CN' || language === 'zh') return 'CNY';
    if (region === 'US') return 'USD';
    if (region === 'CH' || region === 'LI') return 'CHF';
    if (language === 'en' && !region) return defaultsForLocale(fallbackLocale).currency;
    return language === 'en' && region !== 'CN' ? 'USD' : 'EUR';
  }

  function systemSeparators(tag) {
    const language = languageOfLocale(tag);
    const defaults = defaultsForLocale(language);
    let groupSeparator = defaults.groupSeparator;
    let decimalSeparator = defaults.decimalSeparator;
    try {
      const parts = new Intl.NumberFormat(tag, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).formatToParts(12345.6);
      const group = parts.find((part) => part.type === 'group')?.value;
      const decimal = parts.find((part) => part.type === 'decimal')?.value;
      if (SEPARATORS.includes(group)) groupSeparator = group;
      if (SEPARATORS.includes(decimal)) decimalSeparator = decimal;
    } catch (error) {
      // Keep locale defaults on platforms with limited Intl support.
    }
    if (groupSeparator === decimalSeparator) {
      decimalSeparator = groupSeparator === ',' ? '.' : ',';
    }
    return { groupSeparator, decimalSeparator };
  }

  function systemPreferences(locale) {
    const tag = systemLocaleTag(locale);
    const separators = systemSeparators(tag);
    return {
      dateFormat: 'locale',
      timeFormat: systemTimeFormat(tag),
      currency: systemCurrency(tag, languageOfLocale(tag)),
      groupSeparator: separators.groupSeparator,
      decimalSeparator: separators.decimalSeparator,
    };
  }

  function normalizePreferences(input = {}, locale = 'en') {
    const defaults = defaultsForLocale(locale);
    const system = systemPreferences(locale);
    const dateFormat = input.dateFormat === FOLLOW_SYSTEM
      ? system.dateFormat
      : (DATE_FORMATS.includes(input.dateFormat) ? input.dateFormat : defaults.dateFormat);
    const timeFormat = input.timeFormat === FOLLOW_SYSTEM
      ? system.timeFormat
      : (TIME_FORMATS.includes(input.timeFormat) ? input.timeFormat : defaults.timeFormat);
    const currency = input.currency === FOLLOW_SYSTEM
      ? system.currency
      : (CURRENCIES.includes(input.currency) ? input.currency : defaults.currency);
    let groupSeparator = input.groupSeparator === FOLLOW_SYSTEM
      ? system.groupSeparator
      : (SEPARATORS.includes(input.groupSeparator) ? input.groupSeparator : defaults.groupSeparator);
    let decimalSeparator = input.decimalSeparator === FOLLOW_SYSTEM
      ? system.decimalSeparator
      : (SEPARATORS.includes(input.decimalSeparator) ? input.decimalSeparator : defaults.decimalSeparator);

    // A number cannot use the same glyph for grouping and decimals. When the
    // user picks the symbol already used by the other side, move the other side
    // to the alternative instead of showing ambiguous numbers.
    if (groupSeparator === decimalSeparator) {
      if (input.groupSeparator && !input.decimalSeparator) {
        decimalSeparator = groupSeparator === ',' ? '.' : ',';
      } else if (input.decimalSeparator && !input.groupSeparator) {
        groupSeparator = decimalSeparator === ',' ? '.' : ',';
      } else {
        groupSeparator = decimalSeparator === ',' ? '.' : ',';
      }
    }

    return { dateFormat, timeFormat, currency, groupSeparator, decimalSeparator };
  }

  function formatNumber(value, options = {}) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '';
    const prefs = normalizePreferences(options, options.locale || 'en');
    const minimumFractionDigits = Number.isInteger(options.minimumFractionDigits) ? options.minimumFractionDigits : 0;
    const maximumFractionDigits = Number.isInteger(options.maximumFractionDigits)
      ? Math.max(options.maximumFractionDigits, minimumFractionDigits)
      : Math.max(2, minimumFractionDigits);

    // en-US always emits "," for groups and "." for decimals, so replacing them
    // through a temporary marker keeps the selected convention exact.
    const formatted = new Intl.NumberFormat('en-US', {
      useGrouping: true,
      minimumFractionDigits,
      maximumFractionDigits,
    }).format(num);
    return formatted
      .replace(/,/g, '\u0000')
      .replace(/\./g, prefs.decimalSeparator)
      .replace(/\u0000/g, prefs.groupSeparator);
  }

  function formatCurrency(value, options = {}) {
    const prefs = normalizePreferences(options, options.locale || 'en');
    const meta = CURRENCY_META[prefs.currency];
    const amount = formatNumber(value, {
      ...prefs,
      locale: options.locale,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    if (meta.suffix) return `${amount}\u00a0${meta.symbol}`;
    return meta.symbol.length > 1 ? `${meta.symbol}\u00a0${amount}` : `${meta.symbol}${amount}`;
  }

  function formatDate(date, options = {}) {
    const value = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(value.getTime())) return '';
    const locale = options.locale || 'en';
    const dateFormat = DATE_FORMATS.includes(options.dateFormat)
      ? options.dateFormat
      : defaultsForLocale(options.localeKey || 'en').dateFormat;

    // 「跟随语言」用应用所选语言（如 de-DE），不再被系统语言覆盖；「跟随系统」才用系统语言。
    if (dateFormat === 'locale') {
      return new Intl.DateTimeFormat(locale || systemLocaleTag(locale), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(value);
    }
    if (dateFormat === FOLLOW_SYSTEM) {
      return new Intl.DateTimeFormat(systemLocaleTag(locale), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(value);
    }

    const year = String(value.getFullYear()).padStart(4, '0');
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    if (dateFormat === 'ymd') return `${year}/${month}/${day}`;
    if (dateFormat === 'dmy') return `${day}/${month}/${year}`;
    return `${month}/${day}/${year}`;
  }

  function formatTime(date, options = {}) {
    const value = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(value.getTime())) return '';
    const locale = options.locale || 'en';
    const timeFormat = options.timeFormat === FOLLOW_SYSTEM
      ? systemTimeFormat(systemLocaleTag(locale))
      : (TIME_FORMATS.includes(options.timeFormat) ? options.timeFormat : defaultsForLocale(options.localeKey || 'en').timeFormat);
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: timeFormat === '12h',
    }).format(value);
  }

  function formatDateTime(date, options = {}) {
    const value = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(value.getTime())) return '';
    const locale = options.locale || 'en';
    const dateFormat = DATE_FORMATS.includes(options.dateFormat)
      ? options.dateFormat
      : defaultsForLocale(options.localeKey || 'en').dateFormat;
    const timeFormat = options.timeFormat === FOLLOW_SYSTEM
      ? systemTimeFormat(systemLocaleTag(locale))
      : (TIME_FORMATS.includes(options.timeFormat) ? options.timeFormat : defaultsForLocale(options.localeKey || 'en').timeFormat);

    // 「跟随语言」用应用所选语言（如 de-DE），不再被系统语言覆盖；「跟随系统」才用系统语言。
    if (dateFormat === 'locale') {
      return new Intl.DateTimeFormat(locale || systemLocaleTag(locale), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: timeFormat === '12h',
      }).format(value);
    }
    if (dateFormat === FOLLOW_SYSTEM) {
      return new Intl.DateTimeFormat(systemLocaleTag(locale), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: timeFormat === '12h',
      }).format(value);
    }

    return `${formatDate(value, { locale, dateFormat })} ${formatTime(value, { locale, timeFormat })}`;
  }

  const api = {
    DATE_FORMATS,
    TIME_FORMATS,
    CURRENCIES,
    SEPARATORS,
    FOLLOW_SYSTEM,
    CURRENCY_META,
    defaultsForLocale,
    normalizePreferences,
    formatNumber,
    formatCurrency,
    formatDate,
    formatTime,
    formatDateTime,
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RedPandaRegion = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
