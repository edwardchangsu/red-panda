(function (root) {
  'use strict';

  // Display preferences live in the client. The defaults follow the interface
  // language, but every choice can be overridden from Settings → Language & region.
  const TIME_FORMATS = ['24h', '12h'];
  const CURRENCIES = ['CNY', 'EUR', 'USD'];
  const SEPARATORS = [',', '.'];

  const LOCALE_DEFAULTS = {
    zh: { timeFormat: '24h', currency: 'CNY', groupSeparator: ',', decimalSeparator: '.' },
    en: { timeFormat: '24h', currency: 'USD', groupSeparator: ',', decimalSeparator: '.' },
    de: { timeFormat: '24h', currency: 'EUR', groupSeparator: '.', decimalSeparator: ',' },
  };

  const CURRENCY_META = {
    CNY: { symbol: '¥', suffix: false },
    EUR: { symbol: '€', suffix: true },
    USD: { symbol: '$', suffix: false },
  };

  function defaultsForLocale(locale) {
    return { ...(LOCALE_DEFAULTS[locale] || LOCALE_DEFAULTS.en) };
  }

  function normalizePreferences(input = {}, locale = 'en') {
    const defaults = defaultsForLocale(locale);
    const timeFormat = TIME_FORMATS.includes(input.timeFormat) ? input.timeFormat : defaults.timeFormat;
    const currency = CURRENCIES.includes(input.currency) ? input.currency : defaults.currency;
    let groupSeparator = SEPARATORS.includes(input.groupSeparator) ? input.groupSeparator : defaults.groupSeparator;
    let decimalSeparator = SEPARATORS.includes(input.decimalSeparator) ? input.decimalSeparator : defaults.decimalSeparator;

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

    return { timeFormat, currency, groupSeparator, decimalSeparator };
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
    return meta.suffix ? `${amount}\u00a0${meta.symbol}` : `${meta.symbol}${amount}`;
  }

  function formatTime(date, options = {}) {
    const value = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(value.getTime())) return '';
    const locale = options.locale || 'en';
    const timeFormat = TIME_FORMATS.includes(options.timeFormat)
      ? options.timeFormat
      : defaultsForLocale(options.localeKey || 'en').timeFormat;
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
    const timeFormat = TIME_FORMATS.includes(options.timeFormat)
      ? options.timeFormat
      : defaultsForLocale(options.localeKey || 'en').timeFormat;
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: timeFormat === '12h',
    }).format(value);
  }

  const api = {
    TIME_FORMATS,
    CURRENCIES,
    SEPARATORS,
    CURRENCY_META,
    defaultsForLocale,
    normalizePreferences,
    formatNumber,
    formatCurrency,
    formatTime,
    formatDateTime,
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RedPandaRegion = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
