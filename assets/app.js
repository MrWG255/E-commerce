(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var t = function (key, params) { return window.I18N.t(key, params); };

  /* ---------- Theme ---------- */

  var THEME_KEY = 'autoec-theme';
  var themeToggle = document.querySelector('[data-theme-toggle]');

  function syncThemeButton() {
    if (!themeToggle) return;
    var isDark = root.dataset.theme === 'dark';
    themeToggle.setAttribute('aria-label', t(isDark ? 'common.theme_to_light' : 'common.theme_to_dark'));
    themeToggle.setAttribute('title', t(isDark ? 'common.theme_to_light' : 'common.theme_to_dark'));
    themeToggle.setAttribute('aria-pressed', String(isDark));
  }

  function applyTheme(theme) {
    root.dataset.theme = theme === 'dark' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, root.dataset.theme); } catch (err) { /* private mode */ }
    syncThemeButton();
  }

  if (!root.dataset.theme) {
    applyTheme('light');
  } else {
    syncThemeButton();
  }

  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  }

  /* ---------- Demo toast ---------- */

  var toastEl = null;
  var toastTimer = null;

  function showToast(message) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, 2800);
  }

  document.addEventListener('click', function (event) {
    var target = event.target.closest('[data-demo]');
    if (!target) return;
    event.preventDefault();
    showToast(t('common.demo_toast'));
  });

  /* ---------- Shared chart helpers ---------- */

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs, text) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        node.setAttribute(key, String(attrs[key]));
      });
    }
    if (typeof text === 'string') node.textContent = text;
    return node;
  }

  function htmlEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === 'string') node.textContent = text;
    return node;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function formatMoney(value) {
    return '¥' + Number(value).toLocaleString('zh-CN');
  }

  function buildDataTable(container, caption, columns, rows) {
    container.replaceChildren();
    var wrap = htmlEl('div', 'table-scroll');
    var table = document.createElement('table');
    table.className = 'data-table';

    var cap = document.createElement('caption');
    cap.className = 'sr-only';
    cap.textContent = caption;
    table.appendChild(cap);

    var thead = document.createElement('thead');
    var headRow = document.createElement('tr');
    columns.forEach(function (col) {
      var th = document.createElement('th');
      th.scope = 'col';
      if (col.numeric) th.className = 'num';
      th.textContent = col.label;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    rows.forEach(function (row) {
      var tr = document.createElement('tr');
      row.forEach(function (cell, index) {
        var td = document.createElement('td');
        if (columns[index].numeric) td.className = 'num';
        td.textContent = String(cell);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    container.appendChild(wrap);
  }

  function wireTableToggle(key) {
    var button = document.querySelector('[data-table-toggle="' + key + '"]');
    var stage = document.querySelector('[data-table-stage="' + key + '"]');
    var table = document.querySelector('[data-table-panel="' + key + '"]');
    if (!button || !stage || !table) return;

    button.addEventListener('click', function () {
      var willShowTable = stage.hidden === false;
      stage.hidden = willShowTable;
      table.hidden = !willShowTable;
      button.setAttribute('aria-expanded', String(willShowTable));
      var label = button.querySelector('[data-toggle-label]');
      if (label) label.textContent = t(willShowTable ? 'data.chart1_toggle_chart' : 'data.chart1_toggle_table');
      if (!willShowTable) window.dispatchEvent(new Event('resize'));
    });
  }

  /* ---------- Daily revenue chart ---------- */

  function weekdayLabel(code) {
    return t('common.weekday_' + code);
  }

  function initSalesChart() {
    var host = document.querySelector('[data-sales-chart]');
    if (!host) return;

    var data = [
      { day: 1, wd: 'tue', value: 7200 },
      { day: 2, wd: 'wed', value: 8100 },
      { day: 3, wd: 'thu', value: 7800 },
      { day: 4, wd: 'fri', value: 10400 },
      { day: 5, wd: 'sat', value: 9200 },
      { day: 6, wd: 'sun', value: 11800 },
      { day: 7, wd: 'mon', value: 13100 },
      { day: 8, wd: 'tue', value: 9800 },
      { day: 9, wd: 'wed', value: 11200 },
      { day: 10, wd: 'thu', value: 12400 },
      { day: 11, wd: 'fri', value: 12900 },
      { day: 12, wd: 'sat', value: 14740 }
    ];

    var lastWidth = 0;
    var resizeTimer = null;

    function render() {
      var W = Math.round(host.clientWidth);
      if (!W || W < 220) return;
      if (W === lastWidth && host.querySelector('svg')) return;
      lastWidth = W;

      var compact = W < 480;
      var H = compact ? 238 : Math.max(300, Math.min(330, Math.round(W * 0.46)));
      var M = compact
        ? { top: 26, right: 56, bottom: 33, left: 44 }
        : { top: 34, right: 78, bottom: 36, left: 56 };
      var plotW = W - M.left - M.right;
      var plotH = H - M.top - M.bottom;
      var maxValue = 15000;
      var ticks = [0, 5000, 10000, 15000];
      var refValue = 8100;
      var daySuffix = t('data.chart1_axis_day');

      function xFor(index) {
        return M.left + (index / (data.length - 1)) * plotW;
      }
      function yFor(value) {
        return M.top + plotH * (1 - value / maxValue);
      }

      var svg = svgEl('svg', {
        viewBox: '0 0 ' + W + ' ' + H,
        role: 'img',
        tabindex: '0',
        'aria-label': t('data.chart1_aria')
      });
      svg.appendChild(svgEl('title', null, t('data.chart1_title')));

      ticks.forEach(function (value) {
        var y = yFor(value);
        svg.appendChild(svgEl('line', {
          x1: M.left, y1: y, x2: M.left + plotW, y2: y,
          class: 'viz-grid-line'
        }));
        svg.appendChild(svgEl('text', {
          x: M.left - 10, y: y + 3.5,
          'text-anchor': 'end',
          class: 'viz-tick'
        }, value === 0 ? '0' : value.toLocaleString('zh-CN')));
      });

      svg.appendChild(svgEl('line', {
        x1: M.left, y1: M.top + plotH,
        x2: M.left + plotW, y2: M.top + plotH,
        class: 'viz-axis-line'
      }));

      var xLabelIndexes = plotW < 360 ? [0, 3, 6, 9, 11] : [0, 2, 4, 6, 8, 11];
      xLabelIndexes.forEach(function (index) {
        svg.appendChild(svgEl('text', {
          x: xFor(index), y: H - 12,
          'text-anchor': index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle',
          class: 'viz-tick'
        }, (index + 1) + daySuffix));
      });

      var linePoints = data.map(function (d, index) {
        return (index === 0 ? 'M' : 'L') + xFor(index).toFixed(2) + ' ' + yFor(d.value).toFixed(2);
      }).join(' ');
      var baselineY = M.top + plotH;
      var areaPath = 'M' + M.left + ' ' + baselineY + ' ' +
        linePoints.substring(1) + ' L' + (M.left + plotW) + ' ' + baselineY + ' Z';

      svg.appendChild(svgEl('path', { d: areaPath, class: 'viz-area' }));

      var refY = yFor(refValue);
      svg.appendChild(svgEl('line', {
        x1: M.left, y1: refY, x2: M.left + plotW, y2: refY,
        class: 'viz-reference-line'
      }));
      svg.appendChild(svgEl('text', {
        x: M.left + plotW,
        y: refY - 6,
        'text-anchor': 'end',
        class: 'viz-reference-label'
      }, t('data.chart1_ref')));

      svg.appendChild(svgEl('path', { d: linePoints, class: 'viz-line' }));

      var lastIndex = data.length - 1;
      var lastX = xFor(lastIndex);
      var lastY = yFor(data[lastIndex].value);
      svg.appendChild(svgEl('circle', { cx: lastX, cy: lastY, r: 4.8, class: 'viz-end-dot' }));
      svg.appendChild(svgEl('text', {
        x: lastX + 1, y: lastY - 12,
        'text-anchor': 'end',
        class: 'viz-end-label'
      }, formatMoney(data[lastIndex].value)));

      var cursorGroup = svgEl('g', { style: 'display:none' });
      var cursorLine = svgEl('line', { x1: 0, y1: M.top, x2: 0, y2: M.top + plotH, class: 'viz-cursor-line' });
      var hoverDot = svgEl('circle', { cx: 0, cy: 0, r: 4.8, class: 'viz-hover-dot' });
      cursorGroup.appendChild(cursorLine);
      cursorGroup.appendChild(hoverDot);
      svg.appendChild(cursorGroup);

      var hitArea = svgEl('rect', { x: M.left, y: M.top, width: plotW, height: plotH, class: 'viz-hit-area' });
      svg.appendChild(hitArea);

      var tooltip = htmlEl('div', 'chart-tooltip');
      tooltip.hidden = true;
      tooltip.setAttribute('role', 'status');
      tooltip.setAttribute('aria-live', 'polite');
      var tipValue = htmlEl('span', 'chart-tooltip-value');
      var tipLabel = htmlEl('span', 'chart-tooltip-label');
      tooltip.appendChild(tipValue);
      tooltip.appendChild(tipLabel);

      host.replaceChildren(svg);
      host.appendChild(tooltip);

      var activeIndex = -1;

      function positionTooltip(index) {
        var svgRect = svg.getBoundingClientRect();
        var hostRect = host.getBoundingClientRect();
        var pointX = (xFor(index) / W) * svgRect.width + (svgRect.left - hostRect.left);
        var pointY = (yFor(data[index].value) / H) * svgRect.height + (svgRect.top - hostRect.top);
        var half = 64;
        tooltip.style.left = clamp(pointX, half, hostRect.width - half) + 'px';
        tooltip.style.top = Math.max(pointY, 54) + 'px';
      }

      function showPoint(index) {
        activeIndex = clamp(index, 0, data.length - 1);
        var d = data[activeIndex];
        var x = xFor(activeIndex);
        var y = yFor(d.value);

        cursorGroup.style.display = '';
        cursorLine.setAttribute('x1', x);
        cursorLine.setAttribute('x2', x);
        hoverDot.setAttribute('cx', x);
        hoverDot.setAttribute('cy', y);

        tipValue.textContent = formatMoney(d.value);
        tipLabel.textContent = t('data.chart1_tooltip', { day: d.day, weekday: weekdayLabel(d.wd) });
        tooltip.hidden = false;
        positionTooltip(activeIndex);
      }

      function hidePoint() {
        cursorGroup.style.display = 'none';
        tooltip.hidden = true;
        activeIndex = -1;
      }

      function indexFromPointer(event) {
        var rect = svg.getBoundingClientRect();
        var x = ((event.clientX - rect.left) / rect.width) * W;
        var ratio = (x - M.left) / plotW;
        return Math.round(ratio * (data.length - 1));
      }

      svg.addEventListener('pointermove', function (event) { showPoint(indexFromPointer(event)); });
      svg.addEventListener('pointerleave', hidePoint);
      svg.addEventListener('focus', function () { showPoint(activeIndex >= 0 ? activeIndex : data.length - 1); });
      svg.addEventListener('blur', hidePoint);
      svg.addEventListener('keydown', function (event) {
        var key = event.key;
        if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End') {
          event.preventDefault();
          var current = activeIndex >= 0 ? activeIndex : data.length - 1;
          if (key === 'ArrowLeft') current -= 1;
          if (key === 'ArrowRight') current += 1;
          if (key === 'Home') current = 0;
          if (key === 'End') current = data.length - 1;
          showPoint(current);
        } else if (key === 'Escape') {
          hidePoint();
        }
      });
    }

    var tableContainer = document.querySelector('[data-table-panel="sales"]');
    if (tableContainer) {
      buildDataTable(
        tableContainer,
        t('data.chart1_title'),
        [{ label: t('data.chart1_th_date') }, { label: t('data.chart1_th_revenue'), numeric: true }],
        data.map(function (d) { return [t('data.chart1_row', { day: d.day, weekday: weekdayLabel(d.wd) }), d.value.toLocaleString('zh-CN')]; })
      );
    }

    wireTableToggle('sales');
    render();

    window.addEventListener('resize', function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        if (!host.hidden) render();
      }, 140);
    });
  }

  /* ---------- Order source bars ---------- */

  function initChannelChart() {
    var host = document.querySelector('[data-channel-chart]');
    if (!host) return;

    var channels = [
      { key: 'ch_douyin_shop', orders: 612, share: '47.7%' },
      { key: 'ch_taobao', orders: 398, share: '31.0%' },
      { key: 'ch_xhs_store', orders: 186, share: '14.5%' },
      { key: 'ch_brand', orders: 88, share: '6.9%' }
    ];
    var maxOrders = channels[0].orders;
    var maxBarWidth = 68;
    var unit = t('data.orders_unit');

    var tooltip = htmlEl('div', 'chart-tooltip channel-tip');
    tooltip.hidden = true;
    var tipValue = htmlEl('span', 'chart-tooltip-value');
    var tipLabel = htmlEl('span', 'chart-tooltip-label');
    tooltip.appendChild(tipValue);
    tooltip.appendChild(tipLabel);
    document.body.appendChild(tooltip);

    function showTip(row, name, channel) {
      row.classList.add('is-active');
      tipValue.textContent = channel.orders.toLocaleString('zh-CN') + ' ' + unit;
      tipLabel.textContent = name + ' · ' + channel.share;
      tooltip.hidden = false;
      var rect = row.getBoundingClientRect();
      var left = clamp(rect.left + rect.width * 0.52, 82, window.innerWidth - 82);
      tooltip.style.left = left + 'px';
      tooltip.style.top = Math.max(rect.top - 1, 68) + 'px';
    }

    function hideTip(row) {
      row.classList.remove('is-active');
      tooltip.hidden = true;
    }

    channels.forEach(function (channel) {
      var name = t('data.' + channel.key);
      var row = htmlEl('div', 'channel-row');
      row.tabIndex = 0;
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', name + ', ' + channel.orders + ' ' + unit + ', ' + channel.share);

      var nameRow = htmlEl('div', 'channel-name');
      nameRow.appendChild(htmlEl('span', null, name));
      var track = htmlEl('div', 'channel-track');
      track.appendChild(htmlEl('span', 'channel-baseline'));

      var bar = htmlEl('div', 'channel-bar');
      var width = (channel.orders / maxOrders) * maxBarWidth;
      bar.style.width = width.toFixed(2) + '%';
      track.appendChild(bar);

      var value = htmlEl('span', 'channel-value', channel.orders + ' ' + unit);
      value.style.left = 'calc(' + width.toFixed(2) + '% + 9px)';
      track.appendChild(value);

      row.appendChild(nameRow);
      row.appendChild(track);
      row.addEventListener('pointerenter', function () { showTip(row, name, channel); });
      row.addEventListener('pointerleave', function () { hideTip(row); });
      row.addEventListener('focus', function () { showTip(row, name, channel); });
      row.addEventListener('blur', function () { hideTip(row); });
      host.appendChild(row);
    });

    function hideAllTips() {
      tooltip.hidden = true;
      var active = host.querySelector('.channel-row.is-active');
      if (active) active.classList.remove('is-active');
    }
    window.addEventListener('scroll', hideAllTips, { passive: true });
    window.addEventListener('resize', hideAllTips);

    var tableContainer = document.querySelector('[data-table-panel="channels"]');
    if (tableContainer) {
      buildDataTable(
        tableContainer,
        t('data.chart2_title'),
        [{ label: t('data.chart2_th_source') }, { label: t('data.chart2_th_orders'), numeric: true }, { label: t('data.chart2_th_share'), numeric: true }],
        channels.map(function (channel) { return [t('data.' + channel.key), channel.orders.toLocaleString('zh-CN'), channel.share]; })
      );
    }

    wireTableToggle('channels');
  }

  /* ---------- Bootstrap + re-render on language change ---------- */

  var initialized = false;
  function initCharts() {
    initialized = true;
    initSalesChart();
    initChannelChart();
    syncThemeButton();
  }

  window.addEventListener('i18n:applied', initCharts);

  // Fallback for offline / file:// where the language fetch never resolves.
  window.setTimeout(function () {
    if (!initialized) initCharts();
  }, 1200);

  if (reduceMotion) {
    var sweep = document.querySelector('.radar-sweep');
    if (sweep) sweep.style.animation = 'none';
  }
})();

/* ---------- Ad Studio campaign builder ---------- */

(function () {
  'use strict';

  var list = document.querySelector('[data-campaign-list]');
  var form = document.querySelector('[data-brief-form]');
  if (!list || !form) return;

  var nameInput = form.querySelector('[name="name"]');
  var audienceInput = form.querySelector('[name="audience"]');
  var benefitsInput = form.querySelector('[name="benefits"]');
  var toneInput = form.querySelector('[name="tone"]');
  var angleInput = form.querySelector('[name="angle"]');
  var offerInput = form.querySelector('[name="offer"]');
  var experienceInput = form.querySelector('[name="experience"]');
  var productName = document.querySelector('[data-product-name]');
  var productCategory = document.querySelector('[data-product-category]');
  var productSignal = document.querySelector('[data-product-signal]');
  var statusEl = document.querySelector('[data-brief-status]');
  var titleEl = document.querySelector('[data-draft-title]');
  var bodyEl = document.querySelector('[data-draft-body]');
  var countEl = document.querySelector('[data-draft-count]');
  var formatLabel = document.querySelector('[data-draft-format-label]');
  var previewTitle = document.querySelector('[data-preview-title]');
  var previewBody = document.querySelector('[data-preview-body]');
  var previewTip = document.querySelector('[data-preview-tip]');
  var promptPreview = document.querySelector('[data-prompt-preview]');
  var aiAvailability = document.querySelector('[data-ai-availability]');
  var currentId = 'focusflow';
  var currentFormat = 'note';
  var dirty = false;
  var drafts = {};
  var locale = 'en-us';

  var campaigns = {
    focusflow: {
      icon: 'i-wand', signal: '+184%', price: '$19/mo', badge: 'Recommended',
      en: {
        name: 'FocusFlow AI meeting notes', category: 'AI productivity · SaaS',
        audience: 'Remote team leads and client-facing consultants',
        benefits: 'Turn every call into a clean recap with decisions, owners and next steps in one click.',
        note: { title: 'My meetings finally leave a paper trail', body: 'I used to finish a client call with three tabs open and no clear next step. FocusFlow turns the conversation into a recap with decisions, owners and follow-ups before I leave the call. It feels less like more software and more like having a calm project coordinator in the room.' },
        video: { title: 'The 15-second meeting reset', body: '00:00 [open laptop] Still rewriting meeting notes?\n00:03 [click record] FocusFlow captures the call.\n00:07 [show recap] Decisions, owners and next steps appear together.\n00:12 [send recap] Send the clean recap before the next meeting.' },
        blog: { title: 'A simple meeting-notes workflow for busy teams', body: '## Start with the decision\nMost meeting notes fail because they collect everything and clarify nothing. Start by naming the decision the meeting needs to make.\n\n## Keep ownership visible\nA useful recap names the next step and the person who owns it. FocusFlow turns that structure into a repeatable workflow after each call.\n\n## Make the next meeting easier\nWhen the last decision and open task are easy to find, the next conversation starts with context instead of a blank page.' },
        listing: { title: 'AI meeting notes that turn calls into next steps', body: 'Capture the conversation, pull out decisions and assign follow-ups from one workspace.\n\n• Transcript and recap in one place\n• Action items with owners\n• Searchable history for every client call' }
      },
      zh: {
        name: 'FocusFlow AI 会议纪要', category: 'AI 效率工具 · SaaS',
        audience: '远程团队负责人和需要面对客户的顾问',
        benefits: '一键把每次通话整理成清晰的回顾，包含决定、负责人和下一步。',
        note: { title: '开完会，终于不会只剩一堆聊天记录', body: '以前开完客户会，我常常开着三个页面，却不知道下一步是什么。FocusFlow 会把通话整理成一份回顾，把决定、负责人和待办放在一起。它更像一个安静的项目协调员，而不是又多了一套软件。' },
        video: { title: '15 秒，把会议重新理顺', body: '00:00【打开电脑】还在手动整理会议纪要？\n00:03【点击记录】FocusFlow 先把通话接住。\n00:07【展示回顾】决定、负责人和下一步自动归在一起。\n00:12【发送回顾】下一场会前，先把上下文发出去。' },
        blog: { title: '忙碌团队如何建立更轻松的会议纪要流程', body: '## 先写清楚要做什么决定\n很多会议纪要的问题，是记下了所有内容，却没有让人更清楚。先从这场会要做的决定开始。\n\n## 让负责人看得见\n有用的回顾要写清下一步和负责人。FocusFlow 把这个结构变成每次通话之后都能重复的流程。\n\n## 让下一场会更容易开始\n上一次的决定和未完成事项都能快速找到，下一场会就不必从一张白纸开始。' },
        listing: { title: '把会议变成下一步行动的 AI 会议纪要', body: '在一个工作区里记录通话、提取决定并分配待办。\n\n• 记录与回顾放在一起\n• 每个行动项都有负责人\n• 每次客户通话都能搜索' }
      }
    },
    creatorkit: {
      icon: 'i-spark', signal: '+146%', price: '$12/mo', badge: 'Fast test',
      en: {
        name: 'CreatorKit caption studio', category: 'Creator tools · SaaS',
        audience: 'Solo creators who publish three or more times a week',
        benefits: 'Turn one rough idea into platform-ready hooks, captions and a simple posting plan.',
        note: { title: 'One idea, three posts, no blank-page panic', body: 'CreatorKit helps me start with the idea I already have, then gives it a hook, a caption and a small posting plan. I still choose the angle. The useful part is getting from “I should post this” to words I can actually edit.' },
        video: { title: 'From rough idea to ready-to-post', body: '00:00 [show notes app] Got an idea but no opening line?\n00:03 [paste a sentence] CreatorKit finds three hooks.\n00:07 [scroll captions] Pick a tone and edit the caption.\n00:12 [tap calendar] Keep the next post on your calendar.' },
        blog: { title: 'A low-stress content workflow for solo creators', body: '## Save the raw idea\nThe first version only needs to be useful to you. Capture the observation, question or lesson before you try to make it sound polished.\n\n## Create options, then choose\nCreatorKit turns one thought into a few hooks and captions so you can compare angles instead of staring at a blank page.\n\n## Keep a small publishing rhythm\nA simple plan beats a large content calendar you never open. Pick the next useful post and give it a place on the calendar.' },
        listing: { title: 'Caption and hook ideas for creators who publish often', body: 'Turn one rough idea into editable hooks, captions and a lightweight posting plan.\n\n• Platform-aware opening lines\n• Captions in your chosen voice\n• A simple calendar for the next post' }
      },
      zh: {
        name: 'CreatorKit 创作者文案工作台', category: '创作者工具 · SaaS',
        audience: '每周发布三次以上内容的独立创作者',
        benefits: '把一个粗略想法变成适合不同平台的开场、文案和简单排期。',
        note: { title: '一个想法，三条内容，不再对着空白页发愁', body: 'CreatorKit 会从我已经有的想法开始，给出开场、文案和简单排期。我仍然自己决定角度。它最有用的地方，是把「我应该发这个」变成真正可以修改的文字。' },
        video: { title: '从粗略想法，到可以发布', body: '00:00【打开备忘录】有想法，却没有第一句？\n00:03【粘贴一句话】CreatorKit 给出三个开场。\n00:07【浏览文案】选一个语气，继续修改。\n00:12【点开日历】把下一条内容放进排期。' },
        blog: { title: '独立创作者如何建立低压力的内容流程', body: '## 先保存原始想法\n第一版只要对自己有用。先把观察、问题或经验记下来，再考虑如何表达得更完整。\n\n## 先做选择，再动笔\nCreatorKit 会把一个想法变成几种开场和文案，你可以比较角度，而不是盯着空白页。\n\n## 保持一个小而稳定的节奏\n一个会真的打开的简单排期，比一份很大的内容日历更有用。' },
        listing: { title: '为高频发布的创作者准备的开场与文案', body: '把一个粗略想法变成可以修改的开场、文案和轻量排期。\n\n• 适合不同平台的开场\n• 保留你语气的文案\n• 下一条内容的简单日历' }
      }
    },
    supportpilot: {
      icon: 'i-comment', signal: '+118%', price: '$39/mo', badge: 'New signal',
      en: {
        name: 'SupportPilot helpdesk assistant', category: 'Customer support · SaaS',
        audience: 'Small online stores answering the same questions every day',
        benefits: 'Draft consistent replies from your help center and route the questions that need a human.',
        note: { title: 'The repeat questions finally have a first stop', body: 'Our small store gets the same delivery and setup questions every day. SupportPilot drafts a reply from our help center, then leaves the unusual cases for a person. We spend less time retyping the basics and more time on the customers who need judgment.' },
        video: { title: 'A calmer first reply', body: '00:00 [inbox fills] Same customer question again?\n00:03 [open answer] SupportPilot finds the help-center answer.\n00:07 [review draft] Check the tone before it goes out.\n00:12 [route case] Send the edge cases to a person.' },
        blog: { title: 'How a small shop can handle repeat support questions', body: '## Separate repeatable from sensitive\nShipping updates and setup questions often have a stable answer. Refunds, exceptions and frustrated customers deserve a human review.\n\n## Start with your own help center\nSupportPilot uses the answers you already trust, which makes the first draft easier to check.\n\n## Keep the handoff visible\nAutomation works best when the customer can reach a person and the team can see why a conversation was routed.' },
        listing: { title: 'A helpdesk assistant for faster, more consistent replies', body: 'Draft answers from your help center and route the questions that need a human review.\n\n• Uses your existing support content\n• Keeps a review step before sending\n• Routes exceptions to your team' }
      },
      zh: {
        name: 'SupportPilot 客服助手', category: '客户支持 · SaaS',
        audience: '每天都要回答重复问题的小型网店',
        benefits: '根据帮助中心起草一致的回复，再把需要人工判断的问题交给团队。',
        note: { title: '那些重复问题，终于有了第一站', body: '我们的小店每天都会遇到相同的物流和使用问题。SupportPilot 会根据帮助中心先起草回复，再把特殊情况交给人工处理。我们少花时间重复打字，把更多时间留给真正需要判断的客户。' },
        video: { title: '让第一条回复更从容', body: '00:00【收件箱变满】又是同一个客户问题？\n00:03【打开答案】SupportPilot 找到帮助中心的说法。\n00:07【检查草稿】发出去之前，先看一眼语气。\n00:12【分配问题】特殊情况交给人工处理。' },
        blog: { title: '小店如何处理每天都会出现的重复客服问题', body: '## 先分清可重复和敏感问题\n物流进度和使用方法通常有固定答案。退款、例外情况和不满意的客户，则应该保留人工检查。\n\n## 从自己的帮助中心开始\nSupportPilot 使用你已经认可的答案，第一版回复更容易核对。\n\n## 让交接过程清楚可见\n自动化最适合的状态，是客户随时能找到人工，团队也知道为什么问题被分配过来。' },
        listing: { title: '让回复更快、更一致的客服助手', body: '根据帮助中心起草回复，把需要人工判断的问题交给团队。\n\n• 使用你已有的客服内容\n• 发送前保留检查步骤\n• 特殊情况自动分配给团队' }
      }
    }
  };

  function currentCampaign() { return campaigns[currentId]; }
  function currentCopy() { return currentCampaign()[locale === 'zh-cn' ? 'zh' : 'en']; }
  function translate(key) {
    return window.I18N && window.I18N.t ? window.I18N.t('ads.' + key) : key;
  }
  function setStatus(key) {
    if (statusEl) statusEl.textContent = translate(key);
  }
  function renderPromptPlan() {
    if (!promptPreview) return;
    var brief = getBrief();
    var language = locale === 'zh-cn' ? '简体中文' : 'English';
    var angle = locale === 'zh-cn'
      ? ({ problem: '痛点', example: '真实用法', benefit: '结果' }[brief.angle] || brief.angle)
      : ({ problem: 'pain point', example: 'use case', benefit: 'outcome' }[brief.angle] || brief.angle);
    var promise = (brief.benefits || (locale === 'zh-cn' ? '待补充' : 'add a concrete promise')).replace(/[。.]$/, '');
    var voice = brief.experience === 'first_person'
      ? (locale === 'zh-cn' ? '第一人称拟定场景' : 'proposed first-person scenario')
      : (locale === 'zh-cn' ? '品牌口吻' : 'brand voice');
    var plan = locale === 'zh-cn'
      ? '为' + (brief.audience || '目标人群') + '，用' + voice + '，从' + angle + '切入。产品承诺：' + promise + '。输出帖子、短视频、SEO 博客和商品页，语言为' + language + '。'
      : 'For ' + (brief.audience || 'the target audience') + ', use a ' + voice + ' and lead with the ' + angle + ' angle. Promise: ' + promise + '. Produce a social post, short video, SEO blog and product listing in ' + language + '.';
    promptPreview.textContent = plan;
  }
  function getBrief() {
    return {
      name: nameInput.value.trim(),
      audience: audienceInput.value.trim(),
      benefits: benefitsInput.value.trim(),
      tone: toneInput.value,
      angle: angleInput.value,
      language: locale,
      offer: offerInput.value.trim(),
      experience: experienceInput.value
    };
  }
  function fillBrief(force) {
    var copy = currentCopy();
    if (!force && dirty) return;
    nameInput.value = copy.name;
    audienceInput.value = copy.audience;
    benefitsInput.value = copy.benefits;
    toneInput.value = 'friendly';
    angleInput.value = 'problem';
    offerInput.value = '';
    experienceInput.value = 'first_person';
    dirty = false;
  }
  function iconMarkup(icon) {
    return '<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#' + icon + '"></use></svg>';
  }
  function renderList() {
    list.replaceChildren();
    Object.keys(campaigns).forEach(function (id) {
      var c = campaigns[id];
      var copy = c[locale === 'zh-cn' ? 'zh' : 'en'];
      var option = document.createElement('button');
      option.type = 'button';
      option.className = 'campaign-option' + (id === currentId ? ' is-selected' : '');
      option.setAttribute('aria-pressed', String(id === currentId));
      option.innerHTML = '<div class="campaign-option-top"><span class="campaign-option-icon">' + iconMarkup(c.icon) + '</span><span class="campaign-option-copy"><strong></strong><small></small></span><span class="campaign-option-badge"></span></div><div class="campaign-option-meta"><span><b>' + c.signal + '</b> ' + (locale === 'zh-cn' ? '趋势信号' : 'signal') + '</span><span><b>' + c.price + '</b> ' + (locale === 'zh-cn' ? '起价' : 'starting') + '</span></div>';
      option.querySelector('strong').textContent = copy.name;
      option.querySelector('small').textContent = copy.category;
      option.querySelector('.campaign-option-badge').textContent = locale === 'zh-cn'
        ? ({'Recommended':'推荐','Fast test':'快速测试','New signal':'新信号'}[c.badge] || c.badge) : c.badge;
      option.addEventListener('click', function () { selectCampaign(id); });
      list.appendChild(option);
    });
  }
  function selectCampaign(id) {
    if (!campaigns[id]) return;
    currentId = id;
    dirty = false;
    fillBrief(true);
    renderList();
    updateBriefProduct();
    loadDrafts(true);
    setStatus('brief_status');
  }
  function updateBriefProduct() {
    var c = currentCampaign();
    var copy = currentCopy();
    productName.textContent = copy.name;
    productCategory.textContent = copy.category;
    productSignal.textContent = c.signal + (locale === 'zh-cn' ? ' 趋势信号' : ' signal');
    renderPromptPlan();
  }
  function buildLocalDrafts() {
    var b = getBrief();
    var name = b.name || currentCopy().name;
    var audience = b.audience || currentCopy().audience;
    var benefits = b.benefits || currentCopy().benefits;
    var firstAudience = audience.split(/,|，| and | 和 /)[0].trim();
    var offer = b.offer ? (locale === 'zh-cn' ? '下一步：' + b.offer : 'Next step: ' + b.offer) : '';
    var firstPerson = b.experience === 'first_person';
    if (locale === 'zh-cn') {
      return {
        note: { title: firstPerson ? '欢迎来到我的频道：最近试到一个很实用的工具' : firstAudience + '，可以这样少走一步', body: firstPerson ? '欢迎来到我的频道。最近我试了试' + name + '，它刚好解决了' + firstAudience + '常遇到的一个卡点。' + benefits + ' 这是一段给你参考的使用场景，具体体验还是建议你亲自试试看。' + (offer || '如果你也遇到这个问题，可以先试一遍。') : firstAudience + ' 经常会遇到同一个卡点。' + name + ' 把流程收在一个地方，让你更快看到下一步。' + benefits + ' ' + (offer || '先用一个真实场景试一遍，看看它能不能省下一步。') },
        video: { title: '15 秒讲清楚：' + name, body: (firstPerson ? '00:00【打开镜头】欢迎来到我的频道，最近我试了一个工具。' : '00:00【问题出现】还在为同一个问题反复返工？') + '\n00:03【打开产品】' + name + ' 先把流程接住。\n00:07【展示结果】' + benefits + '\n00:12【下一步】' + (offer || '从一个真实场景开始试试。') },
        blog: { title: '如何让' + firstAudience + '少一点重复工作', body: '## 先找到最费时间的一步\n很多流程并不是太复杂，而是同一个小问题每天出现。先把这一步写清楚，再决定要不要自动化。\n\n## 让工具服务于流程\n' + name + ' 的重点不是增加一个后台，而是' + benefits + '\n\n## 用一个场景验证\n从一个真实任务开始，记录节省的时间和交接是否更清楚，再决定下一步。' },
        listing: { title: name + '｜给' + firstAudience + '的实用工具', body: benefits + '\n\n• 适合' + audience + '\n• 把重复步骤收在一个工作区\n• 发布前保留人工检查\n\n' + (offer || '先从一个真实场景开始测试') }
      };
    }
    return {
      note: { title: firstPerson ? 'Welcome to my channel: I found a useful new tool' : firstAudience + ', a cleaner way to get unstuck', body: firstPerson ? 'Welcome to my channel. I recently tried ' + name + ' because ' + firstAudience.toLowerCase() + ' kept hitting the same bottleneck. ' + benefits + ' This is a proposed use scenario, so check the details against your own experience before publishing. ' + (offer || 'If that sounds familiar, give it a try.') : firstAudience + ' often loses time at the same small bottleneck. ' + name + ' keeps the workflow in one place so the next step is easier to see. ' + benefits + ' ' + (offer || 'Start with one real use case and see if it removes a step.') },
      video: { title: 'A 15-second look at ' + name, body: (firstPerson ? '00:00 [open camera] Welcome to my channel. I found a tool worth showing you.' : '00:00 [show the problem] Still repeating the same small task?') + '\n00:03 [open product] ' + name + ' gives the workflow a clear first step.\n00:07 [show result] ' + benefits + '\n00:12 [show next step] ' + (offer || 'Try it with one real use case.') },
      blog: { title: 'How ' + firstAudience + ' can remove one repeated task', body: '## Find the bottleneck first\nA workflow does not need to be complicated to waste time. Start with the small problem that appears every day.\n\n## Let the tool support the workflow\n' + name + ' is useful when it helps you ' + benefits.charAt(0).toLowerCase() + benefits.slice(1) + '\n\n## Test one real use case\nTrack whether the handoff is clearer and the repeated step is shorter before you expand the process.' },
      listing: { title: name + ' | A practical tool for ' + firstAudience, body: benefits + '\n\n• Built for ' + audience + '\n• Keeps the repeated workflow in one place\n• Leaves a review step before anything goes out\n\n' + (offer || 'Start with one real use case') }
    };
  }
  function loadDrafts(force) {
    var c = currentCampaign();
    var copy = currentCopy();
    if (force || !drafts[currentId]) drafts[currentId] = JSON.parse(JSON.stringify(copy));
    if (!drafts[currentId].note || force) drafts[currentId] = JSON.parse(JSON.stringify(copy));
    if (force) drafts[currentId] = JSON.parse(JSON.stringify(copy));
    renderDraft();
  }
  function renderDraft() {
    var draft = drafts[currentId] && drafts[currentId][currentFormat];
    if (!draft) return;
    titleEl.value = draft.title;
    bodyEl.value = draft.body;
    formatLabel.textContent = translate('format_' + currentFormat);
    countEl.textContent = bodyEl.value.length + (locale === 'zh-cn' ? ' 个字符' : ' characters');
    var tips = {
      note: locale === 'zh-cn' ? '第一句话尽量贴近客户正在遇到的问题。' : 'Keep the first sentence close to the customer’s problem.',
      video: locale === 'zh-cn' ? '每个镜头只保留一个动作，口播会更自然。' : 'Give each shot one job so the voiceover stays natural.',
      blog: locale === 'zh-cn' ? '用小标题回答问题，读者更容易继续看下去。' : 'Use subheads to answer questions and keep the reader moving.',
      listing: locale === 'zh-cn' ? '把卖点写成结果，再补充具体功能。' : 'Lead with the outcome, then add the concrete feature.'
    };
    previewTitle.textContent = currentFormat === 'note' ? (locale === 'zh-cn' ? '像真实的人在分享' : 'Feels like a real recommendation') : currentFormat === 'video' ? (locale === 'zh-cn' ? '每一秒都有任务' : 'Every second has a job') : currentFormat === 'blog' ? (locale === 'zh-cn' ? '回答问题，而不是堆功能' : 'Answers the question behind the trend') : (locale === 'zh-cn' ? '清楚、具体、方便检查' : 'Clear, specific and easy to verify');
    previewBody.textContent = locale === 'zh-cn' ? '先说清楚谁遇到了什么问题，再让产品承担一个具体的角色。' : 'Name the problem first, then give the product one clear job to do.';
    previewTip.textContent = tips[currentFormat];
  }
  function setFormat(format) {
    if (!drafts[currentId]) loadDrafts(true);
    if (titleEl && bodyEl) {
      drafts[currentId][currentFormat] = { title: titleEl.value, body: bodyEl.value };
    }
    currentFormat = format;
    document.querySelectorAll('[data-draft-tab]').forEach(function (tab) {
      var active = tab.getAttribute('data-draft-tab') === format;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    renderDraft();
  }
  function generateLocal() {
    drafts[currentId] = buildLocalDrafts();
    currentFormat = 'note';
    dirty = false;
    renderDraft();
    setStatus('status_generated');
    document.querySelector('.drafts-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function generateWithServer() {
    var brief = getBrief();
    setStatus('brief_status');
    statusEl.textContent = locale === 'zh-cn' ? '正在检查 DeepSeek 连接…' : 'Checking the DeepSeek connection…';
    fetch('/api/ai/status')
      .then(function (response) { if (!response.ok) throw new Error('status failed'); return response.json(); })
      .then(function (connection) {
        if (!connection.connected) {
          generateLocal();
          setStatus('status_connect_ai');
          return null;
        }
        statusEl.textContent = locale === 'zh-cn' ? '正在请求 DeepSeek 草稿…' : 'Requesting DeepSeek drafts…';
        return fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(brief) })
          .then(function (response) { if (!response.ok) throw new Error('generation failed'); return response.json(); });
      })
      .then(function (result) {
        if (!result) return;
        var offer = getBrief().offer;
        if (offer) {
          Object.keys(result).forEach(function (format) {
            result[format].body += '\n\n' + (locale === 'zh-cn' ? '下一步：' : 'Next step: ') + offer;
          });
        }
        drafts[currentId] = result;
        dirty = false;
        currentFormat = 'note';
        renderDraft();
        setStatus('status_ai');
        document.querySelector('.drafts-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
      .catch(function () {
        generateLocal();
        setStatus('status_ai_unavailable');
      });
  }
  function setAIAvailability(connected) {
    if (!aiAvailability) return;
    aiAvailability.classList.toggle('is-ready', Boolean(connected));
    var label = aiAvailability.querySelector('[data-ai-label]');
    if (label) label.textContent = translate(connected ? 'guardrail_ai' : 'guardrail_connect');
  }
  function refreshAIStatus() {
    fetch('/api/ai/status')
      .then(function (response) { if (!response.ok) throw new Error('status failed'); return response.json(); })
      .then(function (status) { setAIAvailability(status.connected); })
      .catch(function () { setAIAvailability(false); });
  }
  form.addEventListener('input', function () { dirty = true; renderPromptPlan(); });
  form.addEventListener('submit', function (event) { event.preventDefault(); generateWithServer(); });
  document.querySelector('[data-load-example]').addEventListener('click', function () { fillBrief(true); generateLocal(); });
  document.querySelectorAll('[data-draft-tab]').forEach(function (tab) { tab.addEventListener('click', function () { setFormat(tab.getAttribute('data-draft-tab')); }); });
  titleEl.addEventListener('input', function () { drafts[currentId][currentFormat].title = titleEl.value; });
  bodyEl.addEventListener('input', function () {
    drafts[currentId][currentFormat].body = bodyEl.value;
    countEl.textContent = bodyEl.value.length + (locale === 'zh-cn' ? ' 个字符' : ' characters');
  });
  document.querySelector('[data-copy-draft]').addEventListener('click', function () {
    var text = titleEl.value + '\n\n' + bodyEl.value;
    var done = function () { setStatus('status_copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(done); else done();
  });
  document.querySelector('[data-save-draft]').addEventListener('click', function () {
    try { localStorage.setItem('autoec-draft-' + currentId, JSON.stringify(drafts[currentId])); } catch (e) {}
    setStatus('status_saved');
  });
  window.addEventListener('i18n:applied', function () {
    locale = window.I18N.lang;
    renderList();
    updateBriefProduct();
    if (!dirty) {
      fillBrief(true);
      drafts[currentId] = JSON.parse(JSON.stringify(currentCopy()));
    }
    renderDraft();
    refreshAIStatus();
  });
  refreshAIStatus();
  window.setTimeout(function () {
    locale = window.I18N.lang || 'en-us';
    var saved = null;
    try { saved = localStorage.getItem('autoec-draft-' + currentId); } catch (e) {}
    fillBrief(true);
    renderList();
    updateBriefProduct();
    if (saved) {
      try { drafts[currentId] = JSON.parse(saved); } catch (e) {}
    }
    loadDrafts(false);
  }, 10);
})();

/* ---------- DeepSeek connection ---------- */

(function () {
  'use strict';

  var form = document.querySelector('[data-ai-connect-form]');
  if (!form) return;

  var card = document.querySelector('[data-ai-card]');
  var keyInput = form.querySelector('[name="api_key"]');
  var submit = form.querySelector('button[type="submit"]');
  var disconnect = form.querySelector('[data-ai-disconnect]');
  var connectionStatus = document.querySelector('[data-ai-connection-status]');
  var formStatus = document.querySelector('[data-ai-form-status]');
  var connected = false;

  function text(key) {
    return window.I18N && window.I18N.t ? window.I18N.t('accounts.' + key) : key;
  }
  function setFormStatus(key, type) {
    formStatus.textContent = text(key);
    formStatus.classList.remove('is-success', 'is-error');
    if (type) formStatus.classList.add('is-' + type);
  }
  function renderState(next) {
    connected = Boolean(next);
    card.classList.toggle('is-connected', connected);
    connectionStatus.classList.toggle('connected', connected);
    connectionStatus.classList.toggle('pending', !connected);
    connectionStatus.innerHTML = connected
      ? '<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#i-check"></use></svg><span>' + text('ai_status_connected') + '</span>'
      : text('ai_status_pending');
    disconnect.hidden = !connected;
    submit.textContent = connected ? text('ai_reconnect_btn') : text('ai_connect_btn');
  }
  function refresh() {
    fetch('/api/ai/status')
      .then(function (response) { if (!response.ok) throw new Error('status failed'); return response.json(); })
      .then(function (status) {
        renderState(status.connected);
        setFormStatus(status.connected ? 'ai_form_connected' : 'ai_form_idle', status.connected ? 'success' : null);
      })
      .catch(function () {
        renderState(false);
        setFormStatus('ai_form_server', 'error');
      });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var apiKey = keyInput.value.trim();
    if (!apiKey) {
      setFormStatus('ai_form_invalid', 'error');
      keyInput.focus();
      return;
    }
    submit.disabled = true;
    setFormStatus('ai_form_checking');
    fetch('/api/ai/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'deepseek', api_key: apiKey })
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (body) {
          if (!response.ok) {
            var error = new Error(body.error || 'connect failed');
            error.code = body.error;
            throw error;
          }
          return body;
        });
      })
      .then(function () {
        keyInput.value = '';
        renderState(true);
        setFormStatus('ai_form_connected', 'success');
      })
      .catch(function (error) {
        var key = error.code === 'invalid_deepseek_key' ? 'ai_form_invalid_key'
          : error.code === 'deepseek_rate_limited' ? 'ai_form_rate_limited'
          : 'ai_form_error';
        setFormStatus(key, 'error');
      })
      .finally(function () {
        submit.disabled = false;
      });
  });

  disconnect.addEventListener('click', function () {
    disconnect.disabled = true;
    fetch('/api/ai/disconnect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then(function () { renderState(false); setFormStatus('ai_form_idle'); })
      .catch(function () { setFormStatus('ai_form_error', 'error'); })
      .finally(function () { disconnect.disabled = false; });
  });

  window.addEventListener('i18n:applied', function () {
    renderState(connected);
    if (connected) setFormStatus('ai_form_connected', 'success');
  });
  refresh();
})();
