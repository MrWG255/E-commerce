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
  var sourceEl = document.querySelector('[data-draft-source]');
  var source = 'draft_example';
  var generateButton = form.querySelector('button[type="submit"]');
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
        note: {
          title: 'Who’s bringing the spare projector?',
          first_person: 'Hey, welcome back! Picture me packing for a workshop. My last note says “projector sorted.” Great. Then why is the case still under my desk?',
          brand_voice: 'You’re packing for a workshop. The last line in your notes says “projector sorted.” The case is still under your desk.',
          body: 'Open the automatic recap and find the moment someone volunteered to bring a cable. A cable! That leaves the projector itself up for grabs.\n\nChange the line to “Cable covered. Can someone confirm who’s bringing the projector?” Try it on your last planning call and see what’s hiding behind “sorted.”'
        },
        video: { title: 'The 15-second meeting reset', body: '00:00 [open laptop] Still rewriting meeting notes?\n00:03 [click record] FocusFlow captures the call.\n00:07 [show recap] Decisions, owners and next steps appear together.\n00:12 [send recap] Send the clean recap before the next meeting.' },
        blog: {
          title: 'How do you turn “green cover, Friday” into a clear print deadline?',
          first_person: 'Imagine I’m about to send a booklet to the printer. I have a paper sample on my desk, a green pen in my hand and three words from the design call. “Green cover, Friday.” I’d nearly booked the press for Friday. Then I’d wonder what, exactly, was due.',
          brand_voice: 'You’re about to book a press slot for a booklet. On the paper sample in front of you, someone has written “Green cover, Friday.” What exactly is due?',
          body: '## Find the verb next to Friday\nOpen the recap generated from the design call. Look at the line about the cover proof. The designer offered to send it on Friday. The printer was still waiting for approval.\n\n## Give the proof its own line\n“Print green cover Friday” looks tidy enough to put on a calendar. It also skips the moment when someone needs to check how the ink looks on paper. A safer entry reads “Designer sends the green cover proof on Friday. Hold the print booking until the editor approves the color.”\n\n## Read it from the print shop’s side\nCould the printer take that line as permission to start? If there’s any doubt, ask the editor to confirm the approval step. A summary can surface a promise. Only the people on the call can settle an open question.\n\nTry opening the recap of your last deadline discussion. Circle the date and underline the exact thing due that day.'
        },
        listing: { title: 'AI meeting notes that turn calls into next steps', body: 'Capture the conversation, pull out decisions and assign follow-ups from one workspace.\n\n• Transcript and recap in one place\n• Action items with owners\n• Searchable history for every client call' }
      },
      zh: {
        name: 'FocusFlow AI 会议纪要', category: 'AI 效率工具 · SaaS',
        audience: '远程团队负责人和需要面对客户的顾问',
        benefits: '一键把每次通话整理成清晰的回顾，包含决定、负责人和下一步。',
        note: {
          title: '到底谁带投影仪？',
          first_person: '大家好！想象一下，我正准备出门办工作坊，低头看了眼笔记，上面写着「投影搞定」。可装投影仪的箱子怎么还在我脚边？',
          brand_voice: '出门办工作坊前，你看了眼笔记，上面写着「投影搞定」。可装投影仪的箱子还在脚边，到底谁带？',
          body: '翻开工具整理的会后摘要，找到有人主动揽活的那句。好家伙，答应带的只有一根转接线。把群里的提醒改成「转接线有人带了，谁方便把投影仪带到现场？」这就知道还差哪一件了。\n\n试着翻翻上次筹备会的摘要，看看「搞定」两个字后面还藏着什么。'
        },
        video: { title: '15 秒，把会议重新理顺', body: '00:00【打开电脑】还在手动整理会议纪要？\n00:03【点击记录】FocusFlow 先把通话接住。\n00:07【展示回顾】决定、负责人和下一步自动归在一起。\n00:12【发送回顾】下一场会前，先把上下文发出去。' },
        blog: {
          title: '「绿封面，周五」到底是交样还是开印？',
          first_person: '假设我正准备给一本小册子排印期。桌上摊着纸样，手里攥着绿笔，设计会的笔记只剩五个字：「绿封面，周五」。我差点就在周五那栏画个圈。可那天到底要交什么？',
          brand_voice: '你正准备给一本小册子排印期。桌上摊着纸样，设计会的笔记只有五个字：「绿封面，周五」。周五到底要交什么？',
          body: '## 找到跟在日期后面的动作\n打开工具整理的会后摘要，找到讨论封面打样的那一段。设计师答应周五发样张。印厂那边，还得等编辑看过颜色才能排期。\n\n## 单独给样张留一行\n如果把「周五印绿封面」填进日历，纸上油墨的颜色就没人把关了。把它拆成两句试试。「设计师周五交绿色封面样张。编辑确认纸样颜色后，再联系印厂排期。」\n\n## 站在印厂的角度读一遍\n印厂收到这段话，会不会以为已经可以开机？要是会上没说清谁来签样，就把问题留给编辑。工具能帮忙找到会上说过的话，没敲定的事还得问本人。\n\n翻开最近一次讨论交期的会后摘要，圈出日期，再给那天要交的东西画条线。'
        },
        listing: { title: '把会议变成下一步行动的 AI 会议纪要', body: '在一个工作区里记录通话、提取决定并分配待办。\n\n• 记录与回顾放在一起\n• 每个行动项都有负责人\n• 每次客户通话都能搜索' }
      }
    },
    creatorkit: {
      icon: 'i-spark', signal: '+146%', price: '$12/mo', badge: 'Fast test',
      en: {
        name: 'CreatorKit caption studio', category: 'Creator tools · SaaS',
        audience: 'Solo creators who publish three or more times a week',
        benefits: 'Turn one rough idea into platform-ready hooks, captions and a simple posting plan.',
        note: {
          title: 'The best line in a pottery clip might be the squeak',
          first_person: 'Hey, welcome back! Say I’m cutting a clip of a mug coming off the wheel. My caption so far? “Another day in the studio.” Then I hear that tiny squeak as the wire cuts through the clay.',
          brand_voice: 'Your pottery clip opens with a tiny squeak as the wire slides under the mug. Does “Another day in the studio” give anyone a reason to turn up the volume?',
          body: 'Give the caption tool that sound to work with. From the suggested openings, pick the one that invites a listen. Trim it to “Sound on. Hear the moment the mug lets go?”\n\nTry replaying your latest clip with your eyes closed. What sound deserves the first line?'
        },
        video: { title: 'From rough idea to ready-to-post', body: '00:00 [show notes app] Got an idea but no opening line?\n00:03 [paste a sentence] CreatorKit finds three hooks.\n00:07 [scroll captions] Pick a tone and edit the caption.\n00:12 [tap calendar] Keep the next post on your calendar.' },
        blog: {
          title: 'How do you write a caption for two almost identical photos?',
          first_person: 'Imagine I’m posting two photos of the same bowl of soup. I’ve shifted the spoon a finger’s width between shots. My draft says “A quick food styling tip.” Even I’d swipe past that.',
          brand_voice: 'You have two photos of the same bowl of soup. The spoon moved a finger’s width between shots. Your draft says “A quick food styling tip.” How will readers know where to look?',
          body: '## Give the writer one visible detail\nLook at the rim of the bowl. In the first frame the spoon cuts through the reflection of the window. In the second the bright curve runs all the way around. Feed that observation into the caption tool and compare the opening lines it suggests.\n\n## Leave a little puzzle\nAn opening like “Move the spoon for a cleaner reflection” gives the answer away before the second photo. Try “Can you spot where the window disappears?” Save the explanation for the next line. “Slide across and follow the white curve along the rim.”\n\n## Check the crop on a phone\nThe reflection might be easy to see on a laptop and almost invisible on a small screen. If the crop cuts off the rim, widen the frame before you post.\n\nTry this with two neighboring shots from your camera roll. Give the tool one difference a reader can actually find.'
        },
        listing: { title: 'Caption and hook ideas for creators who publish often', body: 'Turn one rough idea into editable hooks, captions and a lightweight posting plan.\n\n• Platform-aware opening lines\n• Captions in your chosen voice\n• A simple calendar for the next post' }
      },
      zh: {
        name: 'CreatorKit 创作者文案工作台', category: '创作者工具 · SaaS',
        audience: '每周发布三次以上内容的独立创作者',
        benefits: '把一个粗略想法变成适合不同平台的开场、文案和简单排期。',
        note: {
          title: '陶艺视频里，最抓耳的是那声「吱」',
          first_person: '大家好！假设我在剪一段陶杯脱离转盘的视频，文案只写了「工作室日常」。回放时，我突然听见切泥线划过杯底，轻轻响了一声。',
          brand_voice: '陶杯脱离转盘的那一刻，切泥线划过杯底，轻轻响了一声。只写「工作室日常」，谁会想到要打开声音？',
          body: '把这个声音写进文案工具，看看它给出的几种开头。挑一句邀请大家仔细听的，再压短一点。「打开声音，听见杯子松开的那一声了吗？」这下，手指已经放在音量键上了。\n\n闭上眼睛听听最近拍的素材，有哪个声音值得写进第一句？'
        },
        video: { title: '从粗略想法，到可以发布', body: '00:00【打开备忘录】有想法，却没有第一句？\n00:03【粘贴一句话】CreatorKit 给出三个开场。\n00:07【浏览文案】选一个语气，继续修改。\n00:12【点开日历】把下一条内容放进排期。' },
        blog: {
          title: '两张几乎一样的照片，怎么写出让人想滑到下一张的文案？',
          first_person: '假设我要发两张汤碗的照片。两次按下快门之间，我只把勺子挪了一指宽。开头写着「分享一个美食摄影技巧」。换成我，看到这句大概也就划走了。',
          brand_voice: '你拍了两张汤碗的照片，只把勺子挪了一指宽。开头写着「分享一个美食摄影技巧」。读者该往哪里看？',
          body: '## 先找出画面里看得见的变化\n沿着碗沿看一圈。第一张里，勺柄把窗户的倒影截成两段。第二张里，那道白色的弧线连起来了。把这个观察交给文案工具，看看它给出哪些开头。\n\n## 把答案留到第二张\n「挪动勺子，让倒影更完整」一上来就揭了底。试着改成「能找到窗户消失在哪儿了吗？」接着再给一点提示。「往左滑，顺着碗沿那道白光看一圈。」读者这下有了想找的东西。\n\n## 在手机上看一遍裁切效果\n电脑上清清楚楚的反光，缩到手机上可能只剩一条细线。如果画面裁掉了碗沿，就先把取景放宽一点。\n\n打开相册挑两张连拍，找一处读者能看见的变化，交给工具试着写个开头。'
        },
        listing: { title: '为高频发布的创作者准备的开场与文案', body: '把一个粗略想法变成可以修改的开场、文案和轻量排期。\n\n• 适合不同平台的开场\n• 保留你语气的文案\n• 下一条内容的简单日历' }
      }
    },
    supportpilot: {
      icon: 'i-comment', signal: '+118%', price: '$39/mo', badge: 'New signal',
      en: {
        name: 'SupportPilot helpdesk assistant', category: 'Customer support · SaaS',
        audience: 'Small online stores answering the same questions every day',
        benefits: 'Draft consistent replies from your help center and route the questions that need a human.',
        note: {
          title: 'The download link works. The file is still missing.',
          first_person: 'Hi again! Imagine I’m answering a message about a missing sewing pattern. I’m halfway through a reply about expired links when I spot the last sentence. “I can see the folder on my phone.”',
          brand_voice: 'A shopper writes that a sewing pattern is missing. Just before sending instructions for an expired link, you spot the last sentence. “I can see the folder on my phone.”',
          body: 'Pull up the support assistant’s draft from the shop guide. Skip the paragraph about getting another link. Lead with “Open the folder and tap the file marked A4 to print at home.” Check that filename against the actual pack first.\n\nTry drafting a reply to one old ticket. Which sentence changes the answer?'
        },
        video: { title: 'A calmer first reply', body: '00:00 [inbox fills] Same customer question again?\n00:03 [open answer] SupportPilot finds the help-center answer.\n00:07 [review draft] Check the tone before it goes out.\n00:12 [route case] Send the edge cases to a person.' },
        blog: {
          title: 'How do you answer a missing receipt request when the email is wrong?',
          first_person: 'Picture me closing up a digital print shop for the evening. One last message lands. “Can you resend my receipt? I typed the wrong address.” My finger would hover over the usual resend reply. Where would that receipt actually go?',
          brand_voice: 'It’s closing time at a digital print shop. A message lands. “Can you resend my receipt? I typed the wrong address.” Where would the usual resend button send it?',
          body: '## Separate the two requests\nAsk the support assistant for a draft based on the shop guide. A standard answer might read “Open your order and choose Resend receipt.” That would send another copy to the address already on file.\n\n## Rewrite the first line\nThe buyer needs to know someone noticed the typo. Try “Thanks for flagging the address. A member of the shop team will check the order with you before sending another copy.” Leave the address itself out of the reply.\n\n## Give the next person a useful note\nRoute the conversation for review with a short internal note. “Possible typo at checkout. Verify the buyer before resending.” Check the shop’s verification procedure before promising a fix or a time.\n\nTry running an old receipt question through the assistant. Add a typo to the scenario and see where you’d hand it over.'
        },
        listing: { title: 'A helpdesk assistant for faster, more consistent replies', body: 'Draft answers from your help center and route the questions that need a human review.\n\n• Uses your existing support content\n• Keeps a review step before sending\n• Routes exceptions to your team' }
      },
      zh: {
        name: 'SupportPilot 客服助手', category: '客户支持 · SaaS',
        audience: '每天都要回答重复问题的小型网店',
        benefits: '根据帮助中心起草一致的回复，再把需要人工判断的问题交给团队。',
        note: {
          title: '下载链接没坏，纸样去哪儿了？',
          first_person: '大家好！假设我在回复一条消息，有位买家找不到刚买的缝纫纸样。我写了一半怎么重新下载，突然看见最后一句：「手机里能看到文件夹。」',
          brand_voice: '买家找不到刚买的缝纫纸样。你正要发一段重新下载的说明，忽然看到最后一句：「手机里能看到文件夹。」',
          body: '打开客服助手根据店铺指南写的草稿，把申请新链接那段删掉。先核对压缩包里的文件名，再把第一句改成「点开文件夹，选标着 A4 的文件，就能在家打印了。」\n\n找一条旧咨询让助手写个回复，看看哪句话会让你换个答法。'
        },
        video: { title: '让第一条回复更从容', body: '00:00【收件箱变满】又是同一个客户问题？\n00:03【打开答案】SupportPilot 找到帮助中心的说法。\n00:07【检查草稿】发出去之前，先看一眼语气。\n00:12【分配问题】特殊情况交给人工处理。' },
        blog: {
          title: '买家填错了邮箱，想补发收据，该怎么回？',
          first_person: '想象一下，我正要给卖电子版画的小店打烊，突然弹出一条消息。「收据能再发一次吗？邮箱好像填错了。」我的手指都快点上常用回复了。等等，重新发一次，收据会到谁手里？',
          brand_voice: '电子版画小店快打烊时，弹出一条消息。「收据能再发一次吗？邮箱好像填错了。」如果直接点重发，收据会到谁手里？',
          body: '## 先拆开消息里的两个请求\n让客服助手参考店铺指南写一份草稿。常规答法可能是「打开订单，选择重新发送收据」。可这样一来，收据还会寄到原先填错的邮箱。\n\n## 第一句先回应邮箱问题\n买家最想确认的是店里有没有留意到地址有误。可以改成「谢谢你提醒。店员会先和你核对订单，再安排补发收据。」回复里也不用写出完整邮箱。\n\n## 给接手的同事留一句话\n把对话转给店员，附上一句内部备注。「结账时可能填错邮箱，补发前请先核对买家身份。」查过店里的核对流程，再决定能否承诺处理时间。\n\n拿一条以往的收据咨询让助手试写一次，再加上填错邮箱这个细节，看看你会在哪一步转给同事。'
        },
        listing: { title: '让回复更快、更一致的客服助手', body: '根据帮助中心起草回复，把需要人工判断的问题交给团队。\n\n• 使用你已有的客服内容\n• 发送前保留检查步骤\n• 特殊情况自动分配给团队' }
      }
    }
  };

  function currentCampaign() { return campaigns[currentId]; }
  function currentCopy() { return currentCampaign()[locale === 'zh-cn' ? 'zh' : 'en']; }
  function translate(key, params) {
    return window.I18N && window.I18N.t ? window.I18N.t('ads.' + key, params) : key;
  }
  function setStatus(key) {
    if (statusEl) statusEl.textContent = translate(key);
  }
  function renderPromptPlan() {
    if (!promptPreview) return;
    promptPreview.textContent = translate('prompt_plan', {
      tone: toneInput.selectedOptions[0].textContent,
      angle: angleInput.selectedOptions[0].textContent,
      voice: translate(experienceInput.value === 'first_person' ? 'prompt_first_person' : 'prompt_brand')
    });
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
    renderPromptPlan();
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
  }
  // Local stories use only the selected example and voice, never free-text fields.
  function exampleStory(format) {
    var story = currentCopy()[format];
    return { title: story.title, body: story[experienceInput.value] + '\n\n' + story.body };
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
        note: exampleStory('note'),
        video: { title: '15 秒讲清楚：' + name, body: (firstPerson ? '00:00【打开镜头】欢迎来到我的频道，最近我试了一个工具。' : '00:00【问题出现】还在为同一个问题反复返工？') + '\n00:03【打开产品】' + name + ' 先把流程接住。\n00:07【展示结果】' + benefits + '\n00:12【下一步】' + (offer || '从一个真实场景开始试试。') },
        blog: exampleStory('blog'),
        listing: { title: name + '｜给' + firstAudience + '的实用工具', body: benefits + '\n\n• 适合' + audience + '\n• 把重复步骤收在一个工作区\n• 发布前保留人工检查\n\n' + (offer || '先从一个真实场景开始测试') }
      };
    }
    return {
      note: exampleStory('note'),
      video: { title: 'A 15-second look at ' + name, body: (firstPerson ? '00:00 [open camera] Welcome to my channel. I found a tool worth showing you.' : '00:00 [show the problem] Still repeating the same small task?') + '\n00:03 [open product] ' + name + ' gives the workflow a clear first step.\n00:07 [show result] ' + benefits + '\n00:12 [show next step] ' + (offer || 'Try it with one real use case.') },
      blog: exampleStory('blog'),
      listing: { title: name + ' | A practical tool for ' + firstAudience, body: benefits + '\n\n• Built for ' + audience + '\n• Keeps the repeated workflow in one place\n• Leaves a review step before anything goes out\n\n' + (offer || 'Start with one real use case') }
    };
  }
  function loadDrafts(force) {
    if (force || !drafts[currentId]) {
      var copy = currentCopy();
      drafts[currentId] = {
        note: exampleStory('note'), blog: exampleStory('blog'),
        video: Object.assign({}, copy.video), listing: Object.assign({}, copy.listing)
      };
      source = 'draft_example';
    }
    renderDraft();
  }
  function renderDraft() {
    var draft = drafts[currentId] && drafts[currentId][currentFormat];
    if (!draft) return;
    titleEl.value = draft.title;
    bodyEl.value = draft.body;
    formatLabel.textContent = translate('format_' + currentFormat);
    sourceEl.textContent = translate(source === 'draft_local' && (currentFormat === 'note' || currentFormat === 'blog')
      ? 'draft_example' : source);
    countEl.textContent = bodyEl.value.length + (locale === 'zh-cn' ? ' 个字符' : ' characters');
    var tips = {
      note: locale === 'zh-cn' ? '第一句话尽量贴近客户正在遇到的问题。' : 'Keep the first sentence close to the customer’s problem.',
      video: locale === 'zh-cn' ? '每个镜头只保留一个动作，口播会更自然。' : 'Give each shot one job so the voiceover stays natural.',
      blog: translate('blog_tip'),
      listing: locale === 'zh-cn' ? '把卖点写成结果，再补充具体功能。' : 'Lead with the outcome, then add the concrete feature.'
    };
    if (currentFormat === 'note' || currentFormat === 'blog') {
      previewTitle.textContent = translate('review_story');
      previewBody.textContent = translate('review_story_body');
    } else {
      previewTitle.textContent = currentFormat === 'video' ? (locale === 'zh-cn' ? '每一秒都有任务' : 'Every second has a job') : (locale === 'zh-cn' ? '清楚、具体、方便检查' : 'Clear, specific and easy to verify');
      previewBody.textContent = locale === 'zh-cn' ? '先说清楚谁遇到了什么问题，再让产品承担一个具体的角色。' : 'Name the problem first, then give the product one clear job to do.';
    }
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
  function showGenerated(result, origin, status) {
    drafts[currentId] = result;
    source = origin;
    dirty = false;
    renderDraft();
    setStatus(status);
    document.querySelector('.drafts-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function generateWithServer() {
    if (generateButton.disabled) return;
    var id = currentId;
    var previous = drafts[id];
    var body = JSON.stringify(getBrief());
    function stillCurrent() {
      return currentId === id && drafts[id] === previous && JSON.stringify(getBrief()) === body;
    }
    generateButton.disabled = true;
    setStatus('status_checking');
    try {
      var connected = await refreshAIStatus();
      if (!stillCurrent()) return;
      if (!connected) {
        showGenerated(buildLocalDrafts(), 'draft_local', 'status_connect_ai');
        return;
      }
      setStatus('status_writing');
      var response = await fetch('/api/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body
      });
      var result = await response.json();
      if (!stillCurrent()) return;
      if (!response.ok) {
        if (result.error === 'brief_echo') setStatus('status_brief_echo');
        else if (result.error === 'missing_voice') setStatus('status_missing_voice');
        else setStatus('status_ai_unavailable');
        return;
      }
      showGenerated(result, 'draft_ai', 'status_ai');
    } catch (error) {
      if (stillCurrent()) setStatus('status_ai_unavailable');
    } finally {
      generateButton.disabled = false;
      if (currentId === id && drafts[id] === previous && !stillCurrent()) setStatus('status_changed');
    }
  }
  function setAIAvailability(connected) {
    if (!aiAvailability) return;
    aiAvailability.classList.toggle('is-ready', Boolean(connected));
    var label = aiAvailability.querySelector('[data-ai-label]');
    if (label) label.textContent = translate(connected ? 'guardrail_ai' : 'guardrail_connect');
  }
  async function refreshAIStatus() {
    var connected = false;
    try {
      var response = await fetch('/api/ai/status');
      if (response.ok) connected = (await response.json()).connected;
    } catch (error) { /* Static demo without a local server. */ }
    setAIAvailability(connected);
    return connected;
  }
  form.addEventListener('input', function () { dirty = true; renderPromptPlan(); });
  form.addEventListener('submit', function (event) { event.preventDefault(); generateWithServer(); });
  document.querySelector('[data-load-example]').addEventListener('click', function () {
    fillBrief(true);
    showGenerated(buildLocalDrafts(), 'draft_local', 'status_generated');
  });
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
  function initializeStudio() {
    locale = window.I18N.lang;
    renderList();
    updateBriefProduct();
    if (!dirty) {
      fillBrief(true);
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem('autoec-draft-' + currentId)); } catch (e) {}
      if (saved) {
        drafts[currentId] = saved;
        source = 'draft_edited';
      }
      loadDrafts(!saved);
    } else {
      renderPromptPlan();
      renderDraft();
    }
    refreshAIStatus();
  }
  window.addEventListener('i18n:ready', initializeStudio);
  if (window.I18N.ready) initializeStudio();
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
