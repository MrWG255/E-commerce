(function () {
  'use strict';

  var LANG_KEY = 'autoec-lang';
  var SUPPORTED = ['en-us', 'zh-cn'];

  var I18N = window.I18N = {
    lang: 'en-us',
    dict: {},
    ready: false
  };

  function detect() {
    try {
      var saved = localStorage.getItem(LANG_KEY);
      if (saved && SUPPORTED.indexOf(saved) >= 0) return saved;
    } catch (err) { /* ignore */ }
    var nav = (navigator.language || navigator.userLanguage || 'en-us').toLowerCase();
    return nav.indexOf('zh') === 0 ? 'zh-cn' : 'en-us';
  }

  function resolve(path) {
    var parts = path.split('.');
    var node = I18N.dict;
    for (var i = 0; i < parts.length; i++) {
      if (node == null) return undefined;
      node = node[parts[i]];
    }
    return node;
  }

  I18N.t = function (key, params) {
    var value = resolve(key);
    if (value == null) return key;
    if (typeof value !== 'string') return key;
    if (params) {
      value = value.replace(/\{(\w+)\}/g, function (_, name) {
        return params[name] != null ? String(params[name]) : '{' + name + '}';
      });
    }
    return value;
  };

  function apply() {
    var lang = I18N.lang;
    var htmlLang = lang === 'zh-cn' ? 'zh-CN' : 'en-US';
    document.documentElement.setAttribute('lang', htmlLang);

    // Plain text nodes
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      var key = el.getAttribute('data-i18n');
      el.textContent = I18N.t(key);
    });

    // Fragments that include trusted markup (br, span, strong, b, em)
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-html]'), function (el) {
      var key = el.getAttribute('data-i18n-html');
      el.innerHTML = I18N.t(key);
    });

    // Attributes, comma separated: "aria-label:key, title:key"
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-attr]'), function (el) {
      var spec = el.getAttribute('data-i18n-attr');
      spec.split(',').forEach(function (pair) {
        var parts = pair.split(':');
        if (parts.length < 2) return;
        var attr = parts.shift().trim();
        var key = parts.join(':').trim();
        el.setAttribute(attr, I18N.t(key));
      });
    });

    // Language toggle label
    var toggle = document.querySelector('[data-lang-toggle]');
    if (toggle) {
      var label = toggle.querySelector('[data-lang-label]');
      if (label) label.textContent = lang === 'en-us' ? '中文' : 'EN';
      toggle.setAttribute('aria-label', I18N.t('common.lang_toggle_aria'));
    }

    window.dispatchEvent(new Event('i18n:applied'));
  }

  function setLang(lang) {
    if (SUPPORTED.indexOf(lang) < 0) lang = 'en-us';
    I18N.lang = lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch (err) { /* ignore */ }
  }

  function load(lang) {
    var url = 'lang/' + lang + '.json';
    return fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('lang load failed: ' + res.status);
        return res.json();
      })
      .then(function (dict) {
        I18N.dict = dict;
        setLang(lang);
        apply();
        I18N.ready = true;
        window.dispatchEvent(new Event('i18n:ready'));
      })
      .catch(function () {
        // Offline / file:// fallback: keep the inline default and flag ready
        // so charts can still render with the inline strings.
        I18N.ready = true;
        window.dispatchEvent(new Event('i18n:ready'));
      });
  }

  // Initial load
  load(detect());

  // Language toggle
  document.addEventListener('click', function (event) {
    var toggle = event.target.closest('[data-lang-toggle]');
    if (!toggle) return;
    var next = I18N.lang === 'en-us' ? 'zh-cn' : 'en-us';
    load(next);
  });
})();
