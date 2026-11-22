/* Ночной брокер · интерактивный MVP-клиент */
(() => {
  const state = {
    page: "overview",
    leads: [],
    selectedId: null,
    filter: "all",
    query: "",
    channelFilter: "all",
    duty: readStored("nb-duty", true),
    settings: readStored("nb-settings", null),
  };

  const iconPaths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
    phone: '<path d="M7 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-2l-4.2-2-2.1 2.1a14 14 0 0 1-6.8-6.8L10 8 8 3H7Z"/>',
    send: '<path d="m21 3-7.2 18-3.8-7-7-3.8L21 3Z"/><path d="M10 14 21 3"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    filter: '<path d="M4 6h16M7 12h10m-7 6h4"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1V10Z"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M8 7h2m4 0h2M8 11h2m4 0h2M8 15h2m4 0h2M10 21v-3h4v3"/>',
    pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.3"/>',
    shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
    sliders: '<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4"/>',
    sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
  };

  function icon(name, cls = "") {
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.sparkle}</svg>`;
  }

  function readStored(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch (_) {
      return fallback;
    }
  }

  function writeStored(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* storage is optional */ }
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char]);
  }

  async function api(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
    let payload = {};
    try { payload = await response.json(); } catch (_) { /* empty response */ }
    if (!response.ok) throw new Error(payload.error || `Ошибка запроса (${response.status})`);
    return payload;
  }

  async function loadLeads({ render = true } = {}) {
    const response = await api("/api/leads");
    state.leads = response.leads || [];
    if (!state.selectedId || !state.leads.some(lead => lead.id === state.selectedId)) {
      state.selectedId = state.leads.find(lead => lead.status !== "spam")?.id || state.leads[0]?.id || null;
    }
    updateLeadCount();
    if (render) renderPage();
  }

  function updateLeadCount() {
    const badge = document.getElementById("nav-lead-count");
    if (badge) badge.textContent = state.leads.length;
  }

  function getLead(id) {
    return state.leads.find(lead => lead.id === id);
  }

  function initials(name = "Клиент") {
    return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase();
  }

  function avatarClass(id = "") {
    const variants = ["mint", "blue", "sand", "lilac", "rose"];
    const n = Array.from(String(id)).reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return variants[n % variants.length];
  }

  function money(value) {
    if (!value) return "Бюджет уточняется";
    const millions = value / 1000000;
    const formatted = Number.isInteger(millions) ? String(millions) : millions.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
    return `${formatted} млн ₽`;
  }

  function statusLabel(status) {
    return ({ ready: "Квалифицирован", new: "Новый", spam: "Спам" })[status] || "Новый";
  }

  function formatDate(isoDate, options = {}) {
    if (!isoDate) return "—";
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("ru-RU", options).format(date);
  }

  function timeAgo(isoDate) {
    if (!isoDate) return "—";
    const minutes = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 60000));
    if (minutes < 1) return "только что";
    if (minutes < 60) return `${minutes} мин назад`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} ч назад`;
    return formatDate(isoDate, { day: "numeric", month: "short" });
  }

  function clock(isoDate) {
    return formatDate(isoDate, { hour: "2-digit", minute: "2-digit" });
  }

  function channelKey(channel) {
    return ({ "Авито": "avito", "Циан": "cian", "Сайт": "site", "Telegram": "telegram" })[channel] || "site";
  }

  function channelMark(channel) {
    const marks = { "Авито": "А", "Циан": "ц", "Сайт": "↗", "Telegram": "↗" };
    return `<span class="channel-mark channel-${channelKey(channel)}">${marks[channel] || "•"}</span>`;
  }

  function leadPreview(lead) {
    const messages = lead.conversation || [];
    const last = messages[messages.length - 1];
    return last?.text || lead.last_message || "Новое обращение";
  }

  function renderStat({ label, value, note, iconName, tone, trend }) {
    return `<article class="metric-card">
      <div class="metric-top"><span>${esc(label)}</span><span class="metric-icon ${tone}">${icon(iconName)}</span></div>
      <div class="metric-value-row"><strong>${esc(value)}</strong>${trend ? `<span class="metric-trend">${icon("arrow")} ${esc(trend)}</span>` : ""}</div>
      <div class="metric-note">${note}</div>
    </article>`;
  }

  function renderLeadRows(leads, compact = false) {
    if (!leads.length) {
      return `<div class="empty-state"><span class="empty-icon">${icon("search")}</span><strong>Ничего не найдено</strong><p>Попробуйте изменить фильтр или запрос.</p></div>`;
    }
    return `<div class="table-scroll"><table class="lead-table ${compact ? "is-compact" : ""}">
      <thead><tr><th>КЛИЕНТ</th><th>КАНАЛ</th><th>ЗАПРОС</th><th>СТАТУС</th><th>ОЦЕНКА</th><th>ВРЕМЯ</th></tr></thead>
      <tbody>${leads.map(lead => `<tr class="lead-row" data-action="open-lead" data-id="${esc(lead.id)}" tabindex="0" role="button" aria-label="Открыть лид ${esc(lead.name)}">
        <td><div class="table-person"><span class="person-avatar ${avatarClass(lead.id)}">${esc(initials(lead.name))}</span><span class="person-copy"><strong>${esc(lead.name)}</strong><small>${esc(lead.phone || "Телефон не указан")}</small></span></div></td>
        <td><div class="channel-cell">${channelMark(lead.channel)}<span>${esc(lead.channel)}</span></div></td>
        <td><div class="request-copy"><strong>${esc(lead.property_type || "Запрос клиента")}</strong><small>${esc(money(lead.budget))}${lead.districts?.length ? ` · ${esc(lead.districts.slice(0, 2).join(", "))}` : ""}</small></div></td>
        <td><span class="status-pill status-${esc(lead.status)}"><i></i>${esc(statusLabel(lead.status))}</span></td>
        <td><span class="score-value ${lead.score >= 70 ? "score-good" : lead.score < 20 ? "score-low" : ""}">${Number(lead.score || 0)}<small>/100</small></span></td>
        <td><span class="time-cell">${esc(timeAgo(lead.created_at))}</span></td>
      </tr>`).join("")}</tbody>
    </table></div>`;
  }

  function renderOverview() {
    const leads = [...state.leads].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const ready = leads.filter(lead => lead.status === "ready").length;
    const spam = leads.filter(lead => lead.status === "spam").length;
    const qualifiedRate = leads.length ? Math.round((ready / leads.length) * 100) : 0;
    const recent = leads.slice(0, 5);
    const dateLabel = formatDate(new Date().toISOString(), { weekday: "long", day: "numeric", month: "long" });
    const chartValues = [2, 4, 3, 6, 9, 7, 11, 8, 5, 7, 4, 3];
    const chartLabels = ["20", "21", "22", "23", "00", "01", "02", "03", "04", "05", "06", "07"];
    const max = Math.max(...chartValues);

    return `<section class="page-view">
      <div class="page-hero">
        <div class="hero-copy">
          <div class="eyebrow"><span class="eyebrow-dot"></span>${esc(dateLabel)} <i>·</i> смена 20:00–08:00</div>
          <h1>Ночная смена под контролем</h1>
          <p>Пока команда отдыхает, обращения получают ответ и попадают в работу.</p>
        </div>
        <div class="hero-actions">
          <button class="button button-light" type="button" data-action="open-channel-modal">${icon("building")}<span>Подключить канал</span></button>
          <button class="button button-primary" type="button" data-action="open-test">${icon("plus")}<span>Тестовый лид</span></button>
        </div>
      </div>

      <div class="metrics-grid">
        ${renderStat({ label: "Входящие лиды", value: leads.length, note: '<span class="note-dot note-mint"></span>За всё время в демо-проекте', iconName: "home", tone: "tone-mint", trend: "Входящие" })}
        ${renderStat({ label: "Готовы к передаче", value: ready, note: `<span class="note-dot note-blue"></span>${qualifiedRate}% обращений квалифицировано`, iconName: "check", tone: "tone-blue", trend: "В работу" })}
        ${renderStat({ label: "Время первого ответа", value: "00:46", note: '<span class="note-dot note-orange"></span>Медиана · демонстрационные данные', iconName: "clock", tone: "tone-orange", trend: "SLA < 15 мин" })}
        ${renderStat({ label: "Отсеяно как спам", value: spam, note: '<span class="note-dot note-violet"></span>Проверка по правилам прототипа', iconName: "shield", tone: "tone-violet", trend: "Фильтр" })}
      </div>

      <div class="overview-grid">
        <section class="panel activity-panel">
          <div class="panel-heading">
            <div><span class="panel-kicker">НОЧНОЙ ПОТОК</span><h2>Входящие обращения</h2><p>Распределение по часам · демонстрационные данные</p></div>
            <button class="select-button" type="button" aria-label="Период: сегодня">Сегодня ${icon("chevron")}</button>
          </div>
          <div class="chart-summary"><strong>${leads.length}</strong><span>обращений в демо-базе</span><span class="chart-legend"><i></i>Лиды</span></div>
          <div class="bar-chart" aria-label="График входящих обращений по часам">${chartValues.map((value, index) => `<div class="bar-column"><div class="bar-wrap"><span class="bar-value">${value}</span><i class="bar ${index === 6 ? "bar-highlight" : ""}" style="height:${Math.max(12, Math.round(value / max * 100))}%"></i></div><small>${chartLabels[index]}:00</small></div>`).join("")}</div>
          <div class="chart-footer"><span><i class="chart-footer-dot"></i>Пиковая активность — 02:00</span><span>20:00 <b>→</b> 08:00</span></div>
        </section>

        <section class="panel assistant-panel">
          <div class="assistant-topline"><span class="assistant-icon">${icon("sparkles")}</span><span class="assistant-active"><i></i>НА СМЕНЕ</span></div>
          <div class="assistant-orbit" aria-hidden="true"><span class="orbit orbit-one"></span><span class="orbit orbit-two"></span><span class="orbit-core">${icon("sparkles")}</span><i class="orbit-star star-one"></i><i class="orbit-star star-two"></i></div>
          <div class="assistant-copy"><span class="panel-kicker">НОЧНОЙ ПОМОЩНИК</span><h2>Ни один лид<br>не останется без ответа.</h2><p>Принимаю обращения, уточняю параметры и готовлю карточку для риелтора.</p></div>
          <div class="assistant-stats"><div><strong>${ready}</strong><span>готовы к работе</span></div><div><strong>${spam}</strong><span>спам отфильтрован</span></div><div><strong>24/7</strong><span>режим приёма</span></div></div>
          <div class="assistant-foot"><span class="small-status-dot"></span>Демо-квалификатор активен<span class="beta-tag">ПРАВИЛА</span></div>
        </section>
      </div>

      <div class="lower-grid">
        <section class="panel leads-panel">
          <div class="panel-heading panel-heading-tight">
            <div><span class="panel-kicker">ПОСЛЕДНИЕ ОБРАЩЕНИЯ</span><h2>Новые лиды</h2></div>
            <button class="text-button" type="button" data-page="leads">Все лиды ${icon("arrow")}</button>
          </div>
          ${renderLeadRows(recent, true)}
          <div class="panel-bottom-link"><button type="button" data-page="leads">Открыть всю базу лидов ${icon("arrow")}</button></div>
        </section>

        <section class="panel readiness-panel">
          <div class="panel-heading panel-heading-tight"><div><span class="panel-kicker">КАЧЕСТВО ОБРАБОТКИ</span><h2>Готовность смены</h2></div><span class="readiness-icon">${icon("check")}</span></div>
          <div class="readiness-score"><div><strong>${qualifiedRate}<small>%</small></strong><span>лидов готовы к передаче</span></div><div class="ring-chart" style="--percent:${qualifiedRate}%"><span>${icon("check")}</span></div></div>
          <div class="readiness-list">
            <div><span class="readiness-key"><i class="ready-key"></i>Квалифицированы</span><strong>${ready}</strong></div>
            <div><span class="readiness-key"><i class="new-key"></i>Ждут уточнений</span><strong>${leads.filter(lead => lead.status === "new").length}</strong></div>
            <div><span class="readiness-key"><i class="spam-key"></i>Спам</span><strong>${spam}</strong></div>
          </div>
          <button class="readiness-action" type="button" data-page="dialogs">Посмотреть диалоги ${icon("arrow")}</button>
        </section>
      </div>
      <div class="disclaimer-line">Демо-версия: квалификация работает на правилах, внешние каналы и CRM пока не подключены.</div>
    </section>`;
  }

  function filteredLeads() {
    const query = state.query.toLocaleLowerCase("ru-RU").trim();
    return state.leads.filter(lead => {
      const statusMatches = state.filter === "all" || lead.status === state.filter;
      const channelMatches = state.channelFilter === "all" || channelKey(lead.channel) === state.channelFilter;
      const text = [lead.name, lead.phone, lead.channel, lead.property_type, lead.last_message, ...(lead.districts || [])].join(" ").toLocaleLowerCase("ru-RU");
      return statusMatches && channelMatches && (!query || text.includes(query));
    });
  }

  function renderLeads() {
    const counts = {
      all: state.leads.length,
      ready: state.leads.filter(lead => lead.status === "ready").length,
      new: state.leads.filter(lead => lead.status === "new").length,
      spam: state.leads.filter(lead => lead.status === "spam").length,
    };
    return `<section class="page-view">
      <div class="page-title-row">
        <div><span class="page-kicker">КЛИЕНТСКАЯ БАЗА</span><h1>Лиды</h1><p>Все входящие обращения в одном месте — уже с кратким портретом клиента.</p></div>
        <button class="button button-primary" type="button" data-action="open-test">${icon("plus")}<span>Добавить тестовый лид</span></button>
      </div>
      <div class="list-overview-strip">
        <div><span class="strip-icon strip-icon-dark">${icon("home")}</span><span><strong>${state.leads.length}</strong><small>всего обращений</small></span></div>
        <div><span class="strip-icon strip-icon-green">${icon("check")}</span><span><strong>${counts.ready}</strong><small>готовы к риелтору</small></span></div>
        <div><span class="strip-icon strip-icon-orange">${icon("clock")}</span><span><strong>${counts.new}</strong><small>нужно уточнить</small></span></div>
        <div class="strip-note"><span class="small-status-dot"></span>Данные сохраняются локально в демо-проекте</div>
      </div>
      <section class="panel lead-list-panel">
        <div class="lead-toolbar">
          <div class="search-field">${icon("search")}<input id="lead-search" type="search" placeholder="Имя, телефон, район…" value="${esc(state.query)}" autocomplete="off" /></div>
          <label class="channel-select-wrap"><span>Канал</span><select id="channel-filter"><option value="all">Все каналы</option><option value="avito" ${state.channelFilter === "avito" ? "selected" : ""}>Авито</option><option value="cian" ${state.channelFilter === "cian" ? "selected" : ""}>Циан</option><option value="site" ${state.channelFilter === "site" ? "selected" : ""}>Сайт</option><option value="telegram" ${state.channelFilter === "telegram" ? "selected" : ""}>Telegram</option></select>${icon("chevron")}</label>
          <button class="button button-light filter-button" type="button" data-action="show-filter-info">${icon("filter")}<span>Фильтр</span></button>
        </div>
        <div class="filter-tabs" role="tablist" aria-label="Фильтр лидов">
          ${[["all", "Все", counts.all], ["ready", "Квалифицированы", counts.ready], ["new", "Новые", counts.new], ["spam", "Спам", counts.spam]].map(([key, label, count]) => `<button type="button" role="tab" aria-selected="${state.filter === key}" class="filter-tab ${state.filter === key ? "is-active" : ""}" data-action="filter-leads" data-filter="${key}">${label}<span>${count}</span></button>`).join("")}
        </div>
        <div id="lead-results">${renderLeadRows(filteredLeads())}</div>
        <div class="table-footer"><span>Показано ${filteredLeads().length} из ${state.leads.length}</span><span>${icon("shield")} Персональные данные остаются в локальном демо-хранилище</span></div>
      </section>
      <div class="disclaimer-line">Оценка готовности — эвристическая, не результат подключённой языковой модели.</div>
    </section>`;
  }

  function renderConversationList(lead, selected) {
    return `<button type="button" class="conversation-list-item ${selected ? "is-selected" : ""}" data-action="select-conversation" data-id="${esc(lead.id)}">
      <span class="person-avatar ${avatarClass(lead.id)}">${esc(initials(lead.name))}</span>
      <span class="conversation-list-copy"><span class="conversation-name-row"><strong>${esc(lead.name)}</strong><small>${esc(timeAgo(lead.created_at))}</small></span><span class="conversation-preview">${esc(leadPreview(lead))}</span><span class="conversation-meta-row">${channelMark(lead.channel)} ${esc(lead.channel)}<span class="status-mini status-mini-${esc(lead.status)}">${esc(statusLabel(lead.status))}</span></span></span>
    </button>`;
  }

  function renderMessages(lead) {
    const messages = lead.conversation || [];
    if (!messages.length) return `<div class="chat-empty">В этом диалоге пока нет сообщений.</div>`;
    return messages.map(message => {
      const role = message.role === "client" ? "client" : message.role === "operator" ? "operator" : "assistant";
      const sender = role === "client" ? lead.name.split(" ")[0] : role === "operator" ? "Риелтор · демо" : "Ночной брокер";
      return `<div class="message-row message-row-${role}">${role === "assistant" ? `<span class="message-bot-avatar">${icon("sparkles")}</span>` : ""}<div class="message-content"><span class="message-sender">${esc(sender)}</span><div class="message-bubble">${esc(message.text)}</div><span class="message-time">${esc(clock(message.created_at))}${role === "operator" ? " · демо" : ""}</span></div>${role === "client" ? `<span class="message-client-avatar ${avatarClass(lead.id)}">${esc(initials(lead.name))}</span>` : ""}</div>`;
    }).join("");
  }

  function renderInsightRows(lead) {
    const district = lead.districts?.length ? lead.districts.join(", ") : "Пока не указан";
    return `<div class="insight-list">
      <div><span>${icon("building")}Цель</span><strong>${esc(lead.goal || "Уточняется")}</strong></div>
      <div><span>${icon("home")}Объект</span><strong>${esc(lead.property_type || "Уточняется")}</strong></div>
      <div><span>${icon("pin")}Районы</span><strong>${esc(district)}</strong></div>
      <div><span>${icon("sparkles")}Бюджет</span><strong>${esc(money(lead.budget))}</strong></div>
      <div><span>${icon("shield")}Ипотека</span><strong>${esc(lead.mortgage || "Уточняется")}</strong></div>
    </div>`;
  }

  function renderDialogs() {
    const selected = getLead(state.selectedId) || state.leads.find(lead => lead.status !== "spam") || state.leads[0];
    if (!selected) return `<section class="page-view"><div class="page-title-row"><div><span class="page-kicker">ВХОДЯЩИЕ СООБЩЕНИЯ</span><h1>Диалоги</h1><p>Общение с клиентами и краткий портрет запроса.</p></div></div><div class="panel empty-state large-empty"><span class="empty-icon">${icon("send")}</span><strong>Пока нет диалогов</strong><p>Создайте тестовое обращение, чтобы проверить сценарий квалификации.</p><button class="button button-primary" data-action="open-test">Создать тестовый лид</button></div></section>`;
    state.selectedId = selected.id;
    const inboxLeads = [...state.leads].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const score = Number(selected.score || 0);
    const safePhone = (selected.phone || "").replace(/[^+\d]/g, "");

    return `<section class="page-view dialog-page">
      <div class="page-title-row dialog-title-row"><div><span class="page-kicker">ВХОДЯЩИЕ СООБЩЕНИЯ</span><h1>Диалоги</h1><p>Ночная смена ведёт переписку и собирает данные для риелтора.</p></div><button class="button button-primary" type="button" data-action="open-test">${icon("plus")}<span>Тестовое обращение</span></button></div>
      <div class="inbox-shell">
        <aside class="inbox-sidebar">
          <div class="inbox-heading"><div><h2>Входящие</h2><span>${inboxLeads.length} диалогов</span></div><button type="button" class="icon-button" aria-label="Настройки входящих">${icon("filter")}</button></div>
          <div class="inbox-search">${icon("search")}<input id="dialog-search" type="search" placeholder="Поиск диалога" /></div>
          <div class="inbox-tabs"><button class="is-active" type="button">Все <span>${inboxLeads.length}</span></button><button type="button" data-action="select-ready-dialogs">Готовые</button></div>
          <div class="conversation-list" id="conversation-list">${inboxLeads.map(lead => renderConversationList(lead, lead.id === selected.id)).join("")}</div>
          <div class="inbox-foot">${icon("shield")} Спам автоматически скрывается из рабочего потока.</div>
        </aside>
        <section class="chat-panel">
          <div class="chat-header">
            <div class="chat-person"><span class="person-avatar ${avatarClass(selected.id)}">${esc(initials(selected.name))}</span><div><strong>${esc(selected.name)}</strong><span>${channelMark(selected.channel)} ${esc(selected.channel)} <i>·</i> ${esc(timeAgo(selected.created_at))}</span></div></div>
            <div class="chat-actions"><span class="status-pill status-${esc(selected.status)}"><i></i>${esc(statusLabel(selected.status))}</span><button class="icon-button" type="button" data-action="open-lead" data-id="${esc(selected.id)}" aria-label="Открыть карточку лида">${icon("external")}</button><button class="icon-button" type="button" aria-label="Ещё действия">${icon("more")}</button></div>
          </div>
          <div class="chat-date-divider"><span>Сегодня</span></div>
          <div class="chat-messages" id="chat-messages">${renderMessages(selected)}</div>
          <div class="chat-composer-wrap">
            <form class="chat-composer" id="reply-form" data-id="${esc(selected.id)}">
              <input type="text" name="text" placeholder="Добавить тестовую реплику…" autocomplete="off" maxlength="1000" aria-label="Текст ответа" />
              <button class="send-button" type="submit" aria-label="Добавить сообщение">${icon("send")}</button>
            </form>
            <div class="composer-disclaimer">${icon("shield")} Демо-режим: реплика сохранится здесь, но не отправится в Авито, Циан или Telegram.</div>
          </div>
        </section>
        <aside class="insight-panel">
          <div class="insight-header"><span class="panel-kicker">ПОРТРЕТ КЛИЕНТА</span><button class="icon-button" type="button" data-action="open-lead" data-id="${esc(selected.id)}" aria-label="Открыть подробную карточку">${icon("external")}</button></div>
          <div class="insight-profile"><span class="person-avatar avatar-large ${avatarClass(selected.id)}">${esc(initials(selected.name))}</span><strong>${esc(selected.name)}</strong><span>${esc(selected.phone || "Телефон не указан")}</span></div>
          <div class="quality-card"><div class="quality-top"><span>Готовность лида</span><strong class="${score >= 70 ? "score-good" : ""}">${score}<small>/100</small></strong></div><div class="quality-track"><i style="width:${Math.max(0, Math.min(100, score))}%"></i></div><small>${selected.status === "ready" ? "Можно передать дежурному риелтору" : selected.status === "spam" ? "Обращение помечено как спам" : "Нужно уточнить несколько параметров"}</small></div>
          <div class="insight-fields"><div class="insight-section-title">ИЗВЛЕЧЁННЫЕ ДАННЫЕ</div>${renderInsightRows(selected)}</div>
          <div class="insight-bottom"><a class="phone-action ${safePhone ? "" : "is-disabled"}" ${safePhone ? `href="tel:${esc(safePhone)}"` : "aria-disabled=\"true\""}>${icon("phone")}Позвонить</a><button type="button" class="handoff-action" data-action="handoff" data-id="${esc(selected.id)}">Передать риелтору ${icon("arrow")}</button></div>
        </aside>
      </div>
      <div class="disclaimer-line">Карточка и оценка сформированы демо-квалификатором; настоящая LLM и отправка сообщений ещё не подключены.</div>
    </section>`;
  }

  function connectorCard({ key, title, description, mark, tone, status }) {
    return `<article class="connector-card">
      <div class="connector-card-top"><span class="connector-mark ${tone}">${mark}</span><span class="connector-status ${status === "demo" ? "is-demo" : ""}"><i></i>${status === "demo" ? "Демо" : "Не подключён"}</span></div>
      <h3>${esc(title)}</h3><p>${esc(description)}</p>
      <button class="connector-button ${status === "demo" ? "" : "button-outline"}" type="button" data-action="connect-channel" data-channel="${key}">${status === "demo" ? "Посмотреть настройки" : "Подключить"}${icon("arrow")}</button>
    </article>`;
  }

  function renderChannels() {
    const channels = [
      { key: "avito", title: "Авито", description: "Объявления и обращения в чат по недвижимости.", mark: "А", tone: "mark-avito", status: "demo" },
      { key: "cian", title: "Циан", description: "Новые запросы по объектам и сообщения покупателей.", mark: "ц", tone: "mark-cian", status: "pending" },
      { key: "telegram", title: "Telegram", description: "Бот или рабочий чат для входящих сообщений.", mark: "↗", tone: "mark-telegram", status: "pending" },
      { key: "site", title: "Сайт агентства", description: "Форма обратной связи через webhook endpoint.", mark: "⌘", tone: "mark-site", status: "demo" },
    ];
    return `<section class="page-view">
      <div class="page-title-row"><div><span class="page-kicker">ИСТОЧНИКИ ОБРАЩЕНИЙ</span><h1>Каналы связи</h1><p>Подключите источники, чтобы не пропускать заявки в нерабочее время.</p></div><button class="button button-primary" type="button" data-action="open-channel-modal">${icon("plus")}<span>Настроить канал</span></button></div>
      <div class="channel-banner"><div class="channel-banner-icon">${icon("sparkles")}</div><div><strong>Один входящий поток — все площадки</strong><p>В реальном запуске каждому каналу понадобятся его официальные токены, публичный HTTPS webhook и проверка подписи запроса.</p></div><span class="banner-tag">ПОДГОТОВКА К MVP</span></div>
      <div class="connector-grid">${channels.map(connectorCard).join("")}</div>
      <div class="channel-lower-grid">
        <section class="panel endpoint-panel"><div class="panel-heading panel-heading-tight"><div><span class="panel-kicker">ВХОДЯЩИЙ WEBHOOK</span><h2>API-прототип</h2></div><span class="api-status"><i></i>локально</span></div><p>Тестовый endpoint принимает сообщение, оценивает заполненность заявки и возвращает ответ квалификатора.</p><div class="code-block"><span class="http-method">POST</span><code>/api/inbound</code><button type="button" data-action="copy-endpoint" aria-label="Скопировать endpoint">${icon("copy")}</button></div><div class="endpoint-note">${icon("shield")} Это локальный endpoint демонстрации, не публичный адрес для интеграций.</div><button class="text-button" type="button" data-action="open-test">Отправить тестовое обращение ${icon("arrow")}</button></section>
        <section class="panel channel-checklist"><div class="panel-heading panel-heading-tight"><div><span class="panel-kicker">ПЕРЕД ПОДКЛЮЧЕНИЕМ</span><h2>Что понадобится</h2></div><span class="checklist-mark">${icon("check")}</span></div><div class="check-row"><span class="check-number">01</span><div><strong>Публичный HTTPS адрес</strong><small>Webhook должен быть доступен площадке извне.</small></div></div><div class="check-row"><span class="check-number">02</span><div><strong>API-доступ и секреты</strong><small>Храним только на backend, никогда — в браузере.</small></div></div><div class="check-row"><span class="check-number">03</span><div><strong>CRM и правила передачи</strong><small>Сопоставим поля с amoCRM или Битрикс24.</small></div></div></section>
      </div>
      <div class="disclaimer-line">Сейчас все коннекторы — демонстрационные карточки. Реальные API-вызовы и CRM-интеграция не настроены.</div>
    </section>`;
  }

  function currentSettings() {
    return state.settings || { start: "20:00", end: "08:00", autoReply: true, spamFilter: true, firstReply: "Добрый вечер! Я ночной помощник агентства «Дом и Город». Подскажите, пожалуйста, что ищете и на какой бюджет ориентируетесь?" };
  }

  function renderSettings() {
    const settings = currentSettings();
    return `<section class="page-view">
      <div class="page-title-row"><div><span class="page-kicker">ПАРАМЕТРЫ РАБОТЫ</span><h1>Настройки</h1><p>Управляйте ночной сменой, сценарием первого ответа и фильтрами.</p></div><span class="settings-save-hint">${icon("shield")} Изменения хранятся локально в браузере</span></div>
      <form id="settings-form" class="settings-layout">
        <div class="settings-main">
          <section class="panel settings-card"><div class="settings-card-heading"><span class="settings-icon settings-icon-mint">${icon("clock")}</span><div><h2>График дежурства</h2><p>Укажите часы, когда помощник принимает новые обращения.</p></div></div><div class="time-range-fields"><label><span>Начало смены</span><input type="time" name="start" value="${esc(settings.start)}" /></label><span class="time-range-dash">—</span><label><span>Конец смены</span><input type="time" name="end" value="${esc(settings.end)}" /></label></div><div class="settings-inline-note">${icon("sparkles")} Текущее расписание используется в демонстрационной панели, планировщик смены пока не подключён.</div></section>
          <section class="panel settings-card"><div class="settings-card-heading"><span class="settings-icon settings-icon-blue">${icon("sparkles")}</span><div><h2>Первый ответ</h2><p>Текст, с которого начинается ночной диалог с клиентом.</p></div></div><label class="field-label" for="first-reply">Шаблон приветствия</label><textarea class="template-textarea" name="firstReply" id="first-reply" rows="4" maxlength="500">${esc(settings.firstReply)}</textarea><div class="textarea-foot"><span>Демо-квалификатор задаёт уточняющие вопросы по очереди.</span><span id="template-counter">${String(settings.firstReply || "").length} / 500</span></div></section>
          <section class="panel settings-card"><div class="settings-card-heading"><span class="settings-icon settings-icon-orange">${icon("shield")}</span><div><h2>Автоматизация</h2><p>Включите функции, которые будут активны во время смены.</p></div></div><label class="setting-toggle-row"><span><strong>Автоматический первый ответ</strong><small>Ответить на новое сообщение в демо-сценарии.</small></span><input type="checkbox" name="autoReply" ${settings.autoReply ? "checked" : ""} /><i></i></label><label class="setting-toggle-row"><span><strong>Фильтр подозрительных сообщений</strong><small>Эвристические правила для ссылок и спам-фраз.</small></span><input type="checkbox" name="spamFilter" ${settings.spamFilter ? "checked" : ""} /><i></i></label></section>
          <div class="settings-form-actions"><button class="button button-primary" type="submit">Сохранить настройки</button><span>Токены интеграций в демо не запрашиваются.</span></div>
        </div>
        <aside class="settings-side">
          <section class="panel settings-tip-card"><div class="tip-illustration">${icon("sparkles")}</div><span class="panel-kicker">СОВЕТ ПО КВАЛИФИКАЦИИ</span><h3>Короткий вопрос — больше ответов</h3><p>Просите только один недостающий параметр за сообщение. В MVP вопросы формируются правилами, а не языковой моделью.</p><button type="button" class="text-button" data-page="dialogs">Посмотреть диалоги ${icon("arrow")}</button></section>
          <section class="panel settings-danger-card"><div><span class="danger-icon">${icon("shield")}</span><h3>Демо-данные</h3></div><p>Восстановите исходные примеры. Новые обращения и изменения статусов будут удалены.</p><button class="button button-light" type="button" data-action="reset-demo">Сбросить демо-данные</button></section>
        </aside>
      </form>
      <div class="disclaimer-line">В боевом сервисе здесь появятся доступы пользователей, журнал аудита и настройки интеграций.</div>
    </section>`;
  }

  function renderPage() {
    const main = document.getElementById("main-view");
    const pageNames = { overview: "Обзор", leads: "Лиды", dialogs: "Диалоги", channels: "Каналы", settings: "Настройки" };
    document.querySelectorAll(".nav-item[data-page]").forEach(button => button.classList.toggle("is-active", button.dataset.page === state.page));
    const crumb = document.getElementById("breadcrumb-current");
    if (crumb) crumb.textContent = pageNames[state.page] || "Обзор";
    if (main) {
      main.innerHTML = ({
        overview: renderOverview,
        leads: renderLeads,
        dialogs: renderDialogs,
        channels: renderChannels,
        settings: renderSettings,
      })[state.page]();
      main.focus({ preventScroll: true });
    }
    updateLeadCount();
    if (state.page === "dialogs") {
      const messages = document.getElementById("chat-messages");
      if (messages) messages.scrollTop = messages.scrollHeight;
    }
  }

  function setPage(page) {
    if (!["overview", "leads", "dialogs", "channels", "settings"].includes(page)) return;
    state.page = page;
    document.body.classList.remove("sidebar-open");
    renderPage();
  }

  function showToast(message, type = "success") {
    const root = document.getElementById("toast-root");
    if (!root) return;
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span class="toast-mark">${type === "error" ? icon("close") : icon("check")}</span><span>${esc(message)}</span>`;
    root.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    window.setTimeout(() => {
      toast.classList.remove("is-visible");
      window.setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  function closeModal() {
    document.getElementById("modal-root").innerHTML = "";
  }

  function showNewLeadModal() {
    document.getElementById("modal-root").innerHTML = `<div class="modal-backdrop" data-action="close-modal">
      <section class="modal-card new-lead-modal" role="dialog" aria-modal="true" aria-labelledby="new-lead-title">
        <button class="modal-close" type="button" data-action="close-modal" aria-label="Закрыть">${icon("close")}</button>
        <div class="modal-kicker"><span class="eyebrow-dot"></span>ПРОВЕРИТЬ СЦЕНАРИЙ</div><h2 id="new-lead-title">Создать тестовый лид</h2><p class="modal-lead">Отправьте обращение через тот же endpoint, который принимает заявки сервиса.</p>
        <form id="new-lead-form" class="modal-form">
          <div class="form-grid"><label><span>Имя клиента</span><input name="name" maxlength="80" value="Алексей Петров" required /></label><label><span>Источник</span><select name="channel"><option value="avito">Авито</option><option value="cian">Циан</option><option value="site">Сайт агентства</option><option value="telegram">Telegram</option></select></label></div>
          <label><span>Телефон <small>необязательно</small></span><input name="phone" type="tel" placeholder="+7 999 000-00-00" value="+7 999 000-00-00" /></label>
          <label><span>Сообщение клиента</span><textarea name="text" rows="4" maxlength="3000" required>Ищу двухкомнатную квартиру в Хамовниках, бюджет до 18 млн. Рассматриваю семейную ипотеку.</textarea></label>
          <div class="modal-hint">${icon("sparkles")} Будут извлечены бюджет, тип жилья, район и ипотека — без внешней AI-модели.</div>
          <div class="modal-actions"><button class="button button-light" type="button" data-action="close-modal">Отмена</button><button class="button button-primary" type="submit">${icon("send")}<span>Принять обращение</span></button></div>
        </form>
      </section>
    </div>`;
    document.querySelector('#new-lead-form input[name="name"]')?.focus();
  }

  function showChannelModal(channel = "") {
    const names = { avito: "Авито", cian: "Циан", telegram: "Telegram", site: "Сайт агентства" };
    const chosen = names[channel] || "Канал связи";
    document.getElementById("modal-root").innerHTML = `<div class="modal-backdrop" data-action="close-modal">
      <section class="modal-card channel-modal" role="dialog" aria-modal="true" aria-labelledby="channel-modal-title">
        <button class="modal-close" type="button" data-action="close-modal" aria-label="Закрыть">${icon("close")}</button>
        <span class="modal-icon-large">${icon("building")}</span><div class="modal-kicker">ИНТЕГРАЦИЯ · ДЕМО</div><h2 id="channel-modal-title">${channel ? `Подключение: ${esc(chosen)}` : "Подключить канал"}</h2>
        <p class="modal-lead">Сейчас доступен только локальный прототип. Для реального подключения понадобится официальный доступ площадки и публичный HTTPS адрес сервиса.</p>
        <div class="integration-steps"><div><span>01</span><strong>Проверить права приложения</strong><small>Для площадки или бота потребуется отдельный аккаунт и API-доступ.</small></div><div><span>02</span><strong>Настроить защищённый webhook</strong><small>Запросы должны проверяться подписью и обрабатываться на backend.</small></div><div><span>03</span><strong>Сопоставить поля и CRM</strong><small>Настроить передачу контакта, бюджета, района и согласий клиента.</small></div></div>
        <div class="modal-endpoint"><span>Локальный тестовый маршрут</span><code>POST /api/inbound</code><button type="button" data-action="copy-endpoint" aria-label="Скопировать маршрут">${icon("copy")}</button></div>
        <div class="modal-actions"><button class="button button-light" type="button" data-action="close-modal">Закрыть</button><button class="button button-primary" type="button" data-action="open-test">${icon("sparkles")}<span>Проверить на тестовом лиде</span></button></div>
      </section>
    </div>`;
  }

  function showLeadDrawer(id) {
    const lead = getLead(id);
    if (!lead) return;
    const safePhone = (lead.phone || "").replace(/[^+\d]/g, "");
    document.getElementById("modal-root").innerHTML = `<div class="modal-backdrop drawer-backdrop" data-action="close-modal">
      <aside class="lead-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div class="drawer-topbar"><span class="panel-kicker">КАРТОЧКА ОБРАЩЕНИЯ · ${esc(lead.id.toUpperCase())}</span><button class="icon-button" type="button" data-action="close-modal" aria-label="Закрыть">${icon("close")}</button></div>
        <div class="drawer-profile"><span class="person-avatar avatar-large ${avatarClass(lead.id)}">${esc(initials(lead.name))}</span><div><h2 id="drawer-title">${esc(lead.name)}</h2><span>${channelMark(lead.channel)} ${esc(lead.channel)} · ${esc(timeAgo(lead.created_at))}</span></div></div>
        <span class="status-pill status-${esc(lead.status)} drawer-status"><i></i>${esc(statusLabel(lead.status))}</span>
        <div class="drawer-score"><div class="quality-top"><span>Готовность к передаче</span><strong>${Number(lead.score || 0)}<small>/100</small></strong></div><div class="quality-track"><i style="width:${Math.max(0, Math.min(100, Number(lead.score || 0)))}%"></i></div><small>${lead.status === "ready" ? "Достаточно данных для первого звонка" : lead.status === "spam" ? "Сообщение отмечено как подозрительное" : "Запросу нужны уточнения"}</small></div>
        <div class="drawer-section"><div class="drawer-section-heading">Параметры запроса <span>${icon("sparkles")} извлечено автоматически</span></div>${renderInsightRows(lead)}</div>
        <div class="drawer-section"><div class="drawer-section-heading">Контакт</div><div class="contact-info"><span>${icon("phone")}Телефон</span>${safePhone ? `<a href="tel:${esc(safePhone)}">${esc(lead.phone)}</a>` : `<strong>Не указан</strong>`}</div><div class="contact-info"><span>${icon("clock")}Получено</span><strong>${esc(formatDate(lead.created_at, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }))}</strong></div></div>
        <div class="drawer-section"><div class="drawer-section-heading">Последнее сообщение</div><blockquote class="drawer-quote">${esc(lead.last_message || "—")}</blockquote><button class="text-button" type="button" data-action="open-dialog" data-id="${esc(lead.id)}">Открыть диалог ${icon("arrow")}</button></div>
        <div class="drawer-actions"><button class="button button-light" type="button" data-action="mark-spam" data-id="${esc(lead.id)}">${icon("shield")}<span>В спам</span></button><button class="button button-primary" type="button" data-action="mark-ready" data-id="${esc(lead.id)}">${icon("check")}<span>${lead.status === "ready" ? "Передать в CRM" : "Готов к передаче"}</span></button></div>
        <div class="drawer-disclaimer">Демо-действия только меняют статус карточки. CRM не подключена.</div>
      </aside>
    </div>`;
  }

  function updateDuty() {
    const button = document.getElementById("duty-switch");
    const label = document.getElementById("duty-label");
    if (button) {
      button.classList.toggle("is-on", state.duty);
      button.setAttribute("aria-checked", String(state.duty));
    }
    if (label) label.textContent = state.duty ? "Дежурство включено" : "Дежурство выключено";
    document.querySelector(".shift-card")?.classList.toggle("shift-paused", !state.duty);
    const shiftFoot = document.querySelector(".shift-foot span:first-child");
    if (shiftFoot) shiftFoot.textContent = state.duty ? "Смена идёт" : "Смена приостановлена";
  }

  function tickClock() {
    const target = document.getElementById("sidebar-clock");
    if (target) target.textContent = formatDate(new Date().toISOString(), { hour: "2-digit", minute: "2-digit" });
  }

  async function submitNewLead(form) {
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    try {
      const response = await api("/api/inbound", { method: "POST", body: JSON.stringify(payload) });
      closeModal();
      await loadLeads({ render: false });
      state.selectedId = response.lead.id;
      setPage("dialogs");
      showToast(response.lead.status === "ready" ? "Лид квалифицирован и готов к передаче" : response.lead.status === "spam" ? "Обращение добавлено и отмечено как спам" : "Лид создан — нужно уточнить параметры");
    } catch (error) {
      showToast(error.message || "Не удалось принять обращение", "error");
    }
  }

  async function submitReply(form) {
    const input = form.querySelector('input[name="text"]');
    const text = input?.value.trim();
    if (!text) return;
    const id = form.dataset.id;
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      await api(`/api/leads/${encodeURIComponent(id)}/messages`, { method: "POST", body: JSON.stringify({ text }) });
      await loadLeads({ render: false });
      renderPage();
      showToast("Реплика сохранена в демо-диалоге; сообщение не отправлено клиенту");
    } catch (error) {
      showToast(error.message || "Не удалось добавить реплику", "error");
      if (submit) submit.disabled = false;
    }
  }

  async function patchLead(id, patch, toastMessage) {
    try {
      await api(`/api/leads/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
      closeModal();
      await loadLeads({ render: true });
      showToast(toastMessage);
    } catch (error) {
      showToast(error.message || "Не удалось обновить лид", "error");
    }
  }

  function saveSettings(form) {
    const formData = new FormData(form);
    const next = {
      start: formData.get("start") || "20:00",
      end: formData.get("end") || "08:00",
      firstReply: String(formData.get("firstReply") || "").slice(0, 500),
      autoReply: formData.get("autoReply") === "on",
      spamFilter: formData.get("spamFilter") === "on",
    };
    state.settings = next;
    writeStored("nb-settings", next);
    showToast("Настройки сохранены в этом браузере");
  }

  async function copyEndpoint() {
    const value = "POST /api/inbound";
    try {
      await navigator.clipboard.writeText(value);
      showToast("Маршрут скопирован");
    } catch (_) {
      showToast(value, "success");
    }
  }

  document.addEventListener("click", async event => {
    const navButton = event.target.closest("[data-page]");
    if (navButton) {
      event.preventDefault();
      setPage(navButton.dataset.page);
      return;
    }

    if (event.target.matches(".modal-backdrop")) {
      closeModal();
      return;
    }

    const duty = event.target.closest("#duty-switch");
    if (duty) {
      state.duty = !state.duty;
      writeStored("nb-duty", state.duty);
      updateDuty();
      showToast(state.duty ? "Дежурство включено" : "Дежурство приостановлено");
      return;
    }

    const action = event.target.closest("[data-action]");
    if (!action) return;
    const { action: kind, id, filter, channel } = action.dataset;

    switch (kind) {
      case "open-test": showNewLeadModal(); break;
      case "open-channel-modal": showChannelModal(); break;
      case "connect-channel": showChannelModal(channel); break;
      case "close-modal": closeModal(); break;
      case "open-lead": showLeadDrawer(id); break;
      case "open-dialog":
        closeModal(); state.selectedId = id; setPage("dialogs"); break;
      case "select-conversation":
        state.selectedId = id; renderPage(); break;
      case "filter-leads":
        state.filter = filter; renderPage(); break;
      case "select-ready-dialogs":
        state.selectedId = state.leads.find(lead => lead.status === "ready")?.id || state.selectedId;
        renderPage(); break;
      case "mark-ready":
        await patchLead(id, { status: "ready", handoff: true, sent_to_crm: true }, "В демо отмечено как готовое к передаче; CRM не подключена"); break;
      case "mark-spam":
        await patchLead(id, { status: "spam", handoff: false }, "Лид помечен как спам"); break;
      case "handoff":
        await patchLead(id, { handoff: true }, "Диалог отмечен для передачи дежурному риелтору"); break;
      case "reset-demo": {
        const accepted = window.confirm("Сбросить все изменения и восстановить исходные демо-лиды?");
        if (!accepted) return;
        try {
          await api("/api/reset", { method: "POST", body: JSON.stringify({}) });
          state.selectedId = null; state.filter = "all"; state.query = ""; state.channelFilter = "all";
          await loadLeads(); showToast("Исходные демо-данные восстановлены");
        } catch (error) { showToast(error.message || "Не удалось сбросить данные", "error"); }
        break;
      }
      case "copy-endpoint": await copyEndpoint(); break;
      case "show-filter-info": showToast("Используйте вкладки статусов и список каналов слева от фильтра"); break;
    }
  });

  document.addEventListener("submit", event => {
    if (event.target.id === "new-lead-form") {
      event.preventDefault(); submitNewLead(event.target);
    } else if (event.target.id === "reply-form") {
      event.preventDefault(); submitReply(event.target);
    } else if (event.target.id === "settings-form") {
      event.preventDefault(); saveSettings(event.target);
    }
  });

  document.addEventListener("input", event => {
    if (event.target.id === "lead-search") {
      state.query = event.target.value;
      const results = document.getElementById("lead-results");
      if (results) results.innerHTML = renderLeadRows(filteredLeads());
      const footer = document.querySelector(".table-footer > span:first-child");
      if (footer) footer.textContent = `Показано ${filteredLeads().length} из ${state.leads.length}`;
    }
    if (event.target.id === "dialog-search") {
      const query = event.target.value.toLocaleLowerCase("ru-RU").trim();
      const list = document.getElementById("conversation-list");
      if (list) list.innerHTML = [...state.leads].filter(lead => `${lead.name} ${lead.channel} ${lead.last_message || ""}`.toLocaleLowerCase("ru-RU").includes(query)).map(lead => renderConversationList(lead, lead.id === state.selectedId)).join("") || `<div class="conversation-empty">Диалог не найден</div>`;
    }
    if (event.target.id === "first-reply") {
      const counter = document.getElementById("template-counter");
      if (counter) counter.textContent = `${event.target.value.length} / 500`;
    }
  });

  document.addEventListener("change", event => {
    if (event.target.id === "channel-filter") {
      state.channelFilter = event.target.value;
      const results = document.getElementById("lead-results");
      if (results) results.innerHTML = renderLeadRows(filteredLeads());
      const footer = document.querySelector(".table-footer > span:first-child");
      if (footer) footer.textContent = `Показано ${filteredLeads().length} из ${state.leads.length}`;
    }
  });

  document.getElementById("mobile-menu")?.addEventListener("click", () => document.body.classList.toggle("sidebar-open"));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeModal();
    if ((event.key === "Enter" || event.key === " ") && event.target.matches(".lead-row")) {
      event.preventDefault(); showLeadDrawer(event.target.dataset.id);
    }
  });

  async function init() {
    updateDuty();
    tickClock();
    window.setInterval(tickClock, 30_000);
    try {
      await loadLeads();
    } catch (error) {
      document.getElementById("main-view").innerHTML = `<div class="api-error"><span>${icon("shield")}</span><h1>Не удалось подключиться к демо-серверу</h1><p>${esc(error.message)}</p><p>Запустите проект командой <code>python3 server.py</code>.</p><button type="button" class="button button-primary" onclick="location.reload()">Повторить</button></div>`;
    }
  }

  init();
})();
