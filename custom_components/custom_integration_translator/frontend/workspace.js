const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const PAGE_SIZE = 100;

class TranslatorWorkspace extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this.hiddenComplete = true;
    this.items = [];
    this.terms = "";
    this.selected = new Set();
    this.search = "";
    this.integrationSearch = "";
    this.page = 0;
    this.termPreferences = new Map();
    this.provider = "";
    this.estimateId = 0;
    this.usageId = 0;
    this.root = this.shadowRoot;
    this.root.addEventListener("click", e => this.click(e));
    this.root.addEventListener("change", e => this.change(e));
    this.root.addEventListener("input", e => {
      if (e.target.id === "terms") {
        this.terms = e.target.value;
        if (this.item) this.termPreferences.set(this.item.domain, this.terms);
        this.queueEstimate();
      }
      if (e.target.id === "search") {
        this.search = e.target.value;
        this.page = 0;
        this.updateRows();
      }
      if (e.target.id === "integration-search") {
        this.integrationSearch = e.target.value;
        this.updateIntegrationList();
      }
    });
  }

  set hass(value) {
    this.ha = value;
    if (this.isConnected) this.start();
  }
  connectedCallback() { this.start(); }
  disconnectedCallback() {
    clearTimeout(this.estimateTimer);
    this.estimateId++;
    this.usageId++;
  }
  start() {
    if (!this.ha || this.started) return;
    this.started = true;
    this.run(async () => {
      this.settings = await this.call("settings");
      this.provider = this.settings.provider || "";
      this.terms = this.settings.terms || "";
      const query = this.popup ? new URLSearchParams() : new URLSearchParams(location.search);
      const choices = this.languages();
      this.lang = query.get("language") || this.settings.language;
      if (!choices.includes(this.lang)) this.lang = "";
      if (this.lang) {
        await this.list();
        if (this.items.some(i => i.domain === query.get("domain") && !i.error)) {
          await this.detail(query.get("domain"));
        }
      }
    });
  }
  // The languages of the chosen service, or of all of them when another service may take over.
  supportedLanguages() {
    const providers = this.settings.providers || [];
    if (!providers.length) return this.settings.languages;
    const chosen = providers.find(item => item.key === this.provider);
    const pool = this.settings.fallback || !chosen ? providers : [chosen];
    return [...new Set(pool.flatMap(item => item.languages))];
  }
  providerName() {
    const chosen = (this.settings?.providers || []).find(item => item.key === this.provider);
    return chosen?.name || this.t("dem Übersetzungsdienst", "the translation service");
  }
  languages() { return [...new Set([...this.supportedLanguages(), ...this.settings.recoverable])].sort(); }
  t(de, en) { return (this.ha?.language || "en").startsWith("de") ? de : en; }
  label(code) {
    try { return new Intl.DisplayNames([this.ha.language], {type:"language"}).of(code) + ` (${code})`; }
    catch { return code; }
  }
  call(action, data = {}) {
    return this.ha.callWS({type:"custom_integration_translator/workspace", action, ...data});
  }
  async run(work) {
    if (this.busy) return;
    this.busy = true;
    this.message = "";
    this.error = "";
    this.render();
    try { await work(); }
    catch (err) { this.error = err.message || String(err); }
    finally { this.busy = false; this.render(); }
  }
  async list() {
    this.item = null;
    this.estimateKey = null;
    clearTimeout(this.estimateTimer);
    this.estimateId++;
    this.items = await this.call("list", {language:this.lang});
  }
  async detail(domain) {
    this.item = await this.call("detail", {language:this.lang, domain});
    this.terms = this.termPreferences.get(domain) ?? [...new Set([
      ...(this.settings.terms || "").split("\n").map(term => term.trim()).filter(Boolean), this.item.name,
    ])].join("\n");
    this.search = "";
    this.page = 0;
    this.select("missing");
    this.loadUsage();
  }
  async loadUsage() {
    const id = ++this.usageId;
    this.quota = null;
    this.quotaLoading = true;
    this.updateUsage();
    try {
      const quota = await this.call("usage", this.provider ? {provider:this.provider} : {});
      if (id === this.usageId) this.quota = quota;
    } catch {
      if (id === this.usageId) this.quota = {available:false, reason:"unavailable"};
    } finally {
      if (id === this.usageId) { this.quotaLoading = false; this.updateUsage(); }
    }
  }
  queueEstimate() {
    if (!this.item || this.busy) return;
    const texts = [...this.selected].map(index => this.item.rows[index].source);
    const terms = this.terms.split("\n");
    const key = JSON.stringify([texts, terms]);
    if (key === this.estimateKey) { this.updateUsage(); return; }
    this.estimateKey = key;
    clearTimeout(this.estimateTimer);
    const id = ++this.estimateId;
    this.estimate = null;
    if (!texts.length) {
      this.estimate = {selected_phrases:0, unique_phrases:0, words:0, characters:0};
      this.updateUsage();
      return;
    }
    this.updateUsage();
    this.estimateTimer = setTimeout(async () => {
      try {
        const estimate = await this.call("estimate", {texts, terms});
        if (id === this.estimateId) this.estimate = estimate;
      } catch {
        if (id === this.estimateId) this.estimate = {error:true};
      }
      if (id === this.estimateId) this.updateUsage();
    }, 300);
  }
  updateUsage() {
    const box = this.root.querySelector("#usage");
    if (!box) return;
    const t = this.t.bind(this), estimate = this.estimate, quota = this.quota;
    let text = !estimate ? t("Auswahl wird berechnet …", "Calculating selection …") : estimate.error
      ? t("Verbrauchsschätzung derzeit nicht verfügbar.", "Usage estimate is currently unavailable.")
      : t(`${estimate.selected_phrases} ${estimate.selected_phrases === 1 ? "Phrase" : "Phrasen"} · ${estimate.unique_phrases} ${estimate.unique_phrases === 1 ? "unterschiedlicher Text" : "unterschiedliche Texte"} · ca. ${estimate.words} Wörter · geschätzt ${estimate.characters} übertragene Zeichen.`,
          `${estimate.selected_phrases} ${estimate.selected_phrases === 1 ? "phrase" : "phrases"} · ${estimate.unique_phrases} unique ${estimate.unique_phrases === 1 ? "text" : "texts"} · about ${estimate.words} words · estimated ${estimate.characters} transmitted characters.`);
    const name = quota?.provider_name || this.providerName();
    if (this.quotaLoading) text += " " + t("Kontostand wird abgefragt …", "Checking account usage …");
    else if (quota?.available) {
      // Google reports no usage itself; its figures are counted by the integration and say so.
      const counted = quota.estimated;
      text += "\n" + (quota.unlimited
        ? (counted
          ? t(`${name}: ${quota.character_count} Zeichen in diesem Monat gezählt, kein Monatslimit gesetzt.`, `${name}: ${quota.character_count} characters counted this month, no monthly limit set.`)
          : t(`${name} meldet ${quota.character_count} verbrauchte Zeichen und keine feste Zeichengrenze.`, `${name} reports ${quota.character_count} used characters and no fixed character limit.`))
        : (counted
          ? t(`${name}-Budget: ${quota.characters_remaining} von ${quota.character_limit} Zeichen in diesem Monat übrig (von der Integration gezählt).`, `${name} budget: ${quota.characters_remaining} of ${quota.character_limit} characters remaining this month (counted by the integration).`)
          : t(`${name}-Kontostand: ${quota.characters_remaining} von ${quota.character_limit} Zeichen übrig.`, `${name} account: ${quota.characters_remaining} of ${quota.character_limit} characters remaining.`)));
      if (!quota.unlimited && estimate && !estimate.error) {
        const remaining = quota.characters_remaining - estimate.characters;
        text += "\n" + (remaining < 0
          ? t(`Die Auswahl überschreitet den gemeldeten Rest um voraussichtlich ${-remaining} Zeichen.`, `This selection is estimated to exceed the reported balance by ${-remaining} characters.`)
          : t(`Nach dieser Auswahl voraussichtlich ${remaining} Zeichen übrig.`, `Estimated remaining after this selection: ${remaining} characters.`));
      }
    } else if (quota?.reason === "update_required") text += " " + t(`Für den Kontostand bitte ${name} Translator aktualisieren.`, `Update ${name} Translator to show account usage.`);
    else if (quota?.reason === "unsupported") text += " " + t(`Diese ${name}-Anmeldung (OAuth) liefert kein Kontingent. Der Rest ist unbekannt.`, `This ${name} sign-in (OAuth) does not provide quota data. Remaining usage is unknown.`);
    else text += " " + t("Kontostand derzeit nicht verfügbar; der Rest ist unbekannt.", "Account usage is currently unavailable; remaining usage is unknown.");
    box.textContent = text;
    const refresh = this.root.querySelector("#refresh-usage");
    if (refresh) refresh.disabled = this.busy || this.quotaLoading;
  }
  matchingRows() {
    const query = this.search.trim().toLocaleLowerCase();
    return this.item.rows.flatMap((row, index) => !query ||
      [row.source, row.target, row.path.join(" › ")].some(value =>
        String(value ?? "").toLocaleLowerCase().includes(query)) ? [index] : []);
  }
  select(mode) {
    this.selected = new Set(this.matchingRows().filter(index =>
      mode === "all" || (mode === "missing" && this.item.rows[index].target === null)));
  }
  change({target}) {
    if (target.id === "language") {
      this.lang = target.value;
      this.run(() => this.list());
    } else if (target.id === "provider") {
      this.provider = target.value;
      if (!this.supportedLanguages().includes(this.lang)) {
        // The other service does not offer this language: let the user choose again.
        this.lang = "";
        this.item = null;
        this.items = [];
      }
      this.estimateKey = null;
      this.render();
      if (this.item) { this.queueEstimate(); this.loadUsage(); }
    } else if (target.id === "hide") {
      this.hiddenComplete = target.checked;
      this.render();
    } else if (target.dataset.row !== undefined) {
      const index = Number(target.dataset.row);
      if (target.checked) this.selected.add(index); else this.selected.delete(index);
      this.updateSubmit();
    }
  }
  updateSubmit() {
    const submit = this.root.querySelector("#translate");
    if (!submit) return;
    submit.disabled = this.busy || !this.selected.size || this.item.conflict ||
      !this.supportedLanguages().includes(this.lang);
    submit.textContent = this.t("Auswahl übersetzen", "Translate selection") + ` (${this.selected.size})`;
    this.root.querySelector("#selection-status").textContent = this.t(
      `${this.selected.size} Phrasen ausgewählt – auch außerhalb dieser Ansicht.`,
      `${this.selected.size} phrases selected, including phrases outside this view.`);
    this.queueEstimate();
  }
  click(event) {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const id = button.id;
    if (id === "close") return this.dispatchEvent(new Event("cit-close", {bubbles:true, composed:true}));
    if (id === "menu") return this.dispatchEvent(new CustomEvent("hass-toggle-menu", {bubbles:true, composed:true}));
    if (id === "retry") { this.started = false; return this.start(); }
    if (id === "back") return this.run(() => this.list());
    if (id === "refresh-usage") {
      this.estimateKey = null;
      this.queueEstimate();
      return this.loadUsage();
    }
    if (button.dataset.domain) return this.run(() => this.detail(button.dataset.domain));
    if (button.dataset.select) {
      this.select(button.dataset.select);
      for (const checkbox of this.root.querySelectorAll("[data-row]")) {
        checkbox.checked = this.selected.has(Number(checkbox.dataset.row));
      }
      this.updateSubmit();
      return;
    }
    if (button.dataset.page) {
      this.page += Number(button.dataset.page);
      this.updateRows();
      return;
    }
    if (!this.item) return;
    const data = {domain:this.item.domain, language:this.lang};
    if (id === "translate") {
      const paths = [...this.selected].map(index => this.item.rows[index].path);
      return this.run(async () => {
        let result;
        try {
          result = await this.call("translate", {
            ...data, paths, revision:this.item.revision, terms:this.terms.split("\n"),
            ...(this.provider ? {provider:this.provider} : {}),
          });
        } catch (error) { this.loadUsage(); throw error; }
        await this.detail(data.domain);
        const used = result?.provider_name ? ` (${result.provider_name})` : "";
        this.message = this.t(`${paths.length} Phrasen gespeichert${used}.`, `Saved ${paths.length} phrases${used}.`) + " " +
          this.t("Nach einem Neustart von Home Assistant und Neuladen des Browsers werden die Änderungen sichtbar.",
                 "Restart Home Assistant and refresh your browser to see the changes.");
      });
    }
    if (id === "restore") {
      const confirm = this.item.original
        ? this.item.conflict
          ? this.t("Aktuelle Datei zusätzlich als .bak sichern und das ursprüngliche Original wiederherstellen?", "Save the current file as an additional .bak and restore the initial original?")
          : this.t("Die gesicherte Originaldatei wiederherstellen?", "Restore the saved original file?")
        : this.t("Die von diesem Werkzeug erzeugte Sprachdatei löschen?", "Delete the language file created by this tool?");
      if (window.confirm(confirm)) this.run(async () => {
        await this.call("restore", {...data, revision:this.item.revision});
        await this.detail(data.domain);
        this.message = this.t("Änderungen rückgängig gemacht.", "Changes undone.");
      });
    }
    if (id === "download") this.run(async () => {
      const raw = atob(await this.call("original", data));
      const url = URL.createObjectURL(new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], {type:"application/json"}));
      const a = document.createElement("a");
      a.href = url; a.download = this.lang + ".json"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
  }
  listView() {
    const t = this.t.bind(this);
    return `<h2>${t("1 · Integration auswählen","1 · Choose an integration")}</h2>
      <label><input id="hide" type="checkbox" ${this.hiddenComplete ? "checked" : ""}> ${t("Verstecke übersetzte Integrationen","Hide translated integrations")}</label>
      <label class="search integration-search">${t("Integrationen suchen","Search integrations")}
        <input id="integration-search" type="search" value="${escapeHtml(this.integrationSearch)}" placeholder="${t("Name oder Domain","Name or domain")}"></label>
      <div id="integration-list"></div>`;
  }
  integrationItems() {
    const query = this.integrationSearch.trim().toLocaleLowerCase();
    return this.items.filter(item => (!this.hiddenComplete || item.missing || item.conflict || item.error || !item.exists) &&
      (!query || [item.name, item.domain].some(value => String(value ?? "").toLocaleLowerCase().includes(query))));
  }
  integrationGroups() {
    const partial = [], missing = [], review = [], complete = [];
    for (const item of this.integrationItems()) {
      if (item.missing > 0 && item.count > item.missing) partial.push(item);
      else if (item.missing > 0) missing.push(item);
      else if (item.error || item.conflict || !item.exists) review.push(item);
      else complete.push(item);
    }
    const byName = (left, right) => String(left.name || left.domain).localeCompare(
      String(right.name || right.domain), undefined, {sensitivity:"base"}) ||
      String(left.domain).localeCompare(String(right.domain));
    // Small partial gaps are the quickest wins, so surface them first.
    partial.sort((left, right) => left.missing - right.missing || byName(left, right));
    missing.sort(byName);
    review.sort(byName);
    complete.sort(byName);
    return [
      {key:"partial", items:partial, title:this.t("Einige Phrasen fehlen","Some phrases are missing")},
      {key:"missing", items:missing, title:this.t("Übersetzung fehlt vollständig","No target translation yet")},
      {key:"review", items:review, title:this.t("Prüfung erforderlich","Needs review")},
      {key:"complete", items:complete, title:this.t("Vollständig übersetzt","Fully translated")},
    ].filter(group => group.items.length);
  }
  integrationItem(item) {
    const t = this.t.bind(this);
    const status = item.error || (item.conflict ? t("Datei geändert","File changed") :
      item.missing ? (item.missing === item.count ? t(`Alle ${item.count} fehlen`,`All ${item.count} missing`) : t(`${item.missing} fehlen von ${item.count}`,`${item.missing} missing of ${item.count}`)) :
      item.count || item.exists ? t("Vollständig","Complete") : t("Keine Quellphrasen","No source phrases"));
    return `<li><button class="item" data-domain="${escapeHtml(item.domain)}" ${item.error ? "disabled" : ""}>
      <span>${escapeHtml(item.name)}<small>${escapeHtml(item.domain)}</small></span>
      <span>${escapeHtml(status)}</span></button></li>`;
  }
  integrationListMarkup() {
    const groups = this.integrationGroups();
    return groups.map(group => `<section class="integration-group" data-group="${group.key}">
      <h3>${group.title}<small>${group.items.length}</small></h3>
      <ul>${group.items.map(item => this.integrationItem(item)).join("")}</ul>
    </section>`).join("") || this.t("Keine Integrationen für diesen Filter.","No integrations match this filter.");
  }
  updateIntegrationList() {
    const container = this.root.querySelector("#integration-list");
    if (!container) return;
    container.innerHTML = this.integrationListMarkup();
  }
  editor() {
    const t = this.t.bind(this), item = this.item;
    return `<button id="back">‹ ${t("Integrationen","Integrations")}</button>
      <h2>${escapeHtml(item.name)}</h2>
      <p>${t("2 · Phrasen auswählen. Fehlende Texte sind bereits markiert. Vorhandene Werte werden nur bei Auswahl ersetzt.",
            "2 · Choose phrases. Missing texts are selected. Existing values are replaced only when selected.")}</p>
      ${item.conflict ? `<p role="alert">${t("Die Datei wurde außerhalb des Translators geändert. Automatische Änderungen sind gesperrt.","The file changed outside the translator. Automatic changes are blocked.")}</p>` : ""}
      <div class="tools"><button data-select="missing">${t("Nur fehlende","Missing only")}</button>
      <button data-select="all">${t("Alle auswählen","Select all")}</button>
      <button data-select="none">${t("Auswahl aufheben","Clear selection")}</button></div>
      <label class="search">${t("Phrasen suchen","Search phrases")}
        <input id="search" type="search" value="${escapeHtml(this.search)}" placeholder="${t("Quelltext, Übersetzung oder Schlüssel","Source, translation or key")}"></label>
      <p>${t("Suchen und Blättern behalten die Auswahl bei. Die Auswahlknöpfe ersetzen sie mit Treffern aller Seiten; „Auswahl aufheben“ leert alles.",
        "Searching and changing pages preserve your selection. Selection buttons replace it with matching results across all pages; Clear selection clears everything.")}</p>
      <p id="selection-status" role="status" aria-live="polite"></p>
      <nav class="tools" aria-label="${t("Phrasenseiten","Phrase pages")}">
        <button data-page="-1">${t("Zurück","Previous")}</button>
        <span id="page-status" role="status" aria-live="polite"></span>
        <button data-page="1">${t("Weiter","Next")}</button></nav>
      <div id="phrases"></div>
      <label class="terms">${t("Geschützte Wörter, eines pro Zeile","Protected words, one per line")}
        <textarea id="terms" rows="3" placeholder="Home Assistant&#10;ACME">${escapeHtml(this.terms)}</textarea></label>
      <p>${t(`Schreibweise beachten. Nur die ausgewählten Quelltexte werden an ${this.providerName()} übergeben.`,
            `Match the spelling exactly. Only selected source texts are submitted to ${this.providerName()}.`)}</p>
      <section aria-label="${t("Verbrauch und Kontingent","Usage and quota")}">
        <p id="usage" role="status" aria-live="polite"></p>
        <button id="refresh-usage">${t("Kontostand aktualisieren","Refresh account usage")}</button>
        <details><summary>${t("Wie wird der Verbrauch berechnet?", "How is usage calculated?")}</summary><small>${t(`${this.providerName()} zählt Zeichen (Unicode-Codepunkte), einschließlich Leerzeichen und Schutzmarkern. Doppelte Texte zählen einmal pro Auftrag. Die Wortzahl ist nur eine Orientierung. Cache-Treffer, weitere Kontonutzer und verzögerte Verbrauchsmeldungen können das Ergebnis verändern. Auch Teilaufträge vor einem Fehler können Kontingent verbrauchen.`,
          `${this.providerName()} counts characters (Unicode code points), including whitespace and protection markers. Duplicate texts count once per request. Word count is only a guide. Cache hits, other account users and reporting delays can change the result. Partial batches before an error may also consume quota.`)}</small></details>
      </section>
      <button class="primary" id="translate"></button>
      ${item.managed ? `<hr><button id="restore" ${item.conflict && !item.original?"disabled":""}>${item.original ? t("Original wiederherstellen","Restore original") : t("Erzeugte Datei löschen","Delete generated file")}</button>` : ""}
      ${item.initial_available ? `<button id="download">${t("Erste Entwicklerfassung herunterladen","Download initial developer version")}</button>` : ""}`;
  }
  updateRows() {
    const container = this.root.querySelector("#phrases");
    if (!container || !this.item) return;
    const t = this.t.bind(this), item = this.item, matches = this.matchingRows();
    const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
    this.page = Math.max(0, Math.min(this.page, pages - 1));
    const start = this.page * PAGE_SIZE;
    const visible = matches.slice(start, start + PAGE_SIZE);
    container.innerHTML = visible.map(index => {
      const r = item.rows[index];
      return `<label class="phrase"><input type="checkbox" data-row="${index}" ${this.selected.has(index)?"checked":""}>
        <span><small>${escapeHtml(item.source_language)} · ${escapeHtml(r.path.join(" › "))}</small>${escapeHtml(r.source)}</span>
        <span><small>${escapeHtml(this.lang)} · ${r.target === null ? t("fehlt","missing") : r.generated ? t("Maschinell übersetzt","Machine translated") : t("Vorhandene Fassung","Existing translation")}</small>${r.target === null ? "—" : escapeHtml(r.target)}</span></label>`;
    }).join("") || `<p>${item.rows.length ? t("Keine passenden Phrasen.","No matching phrases.") :
      t("Keine Phrasen in einer anderen Quelldatei gefunden.","No phrases found in a separate source file.")}</p>`;
    this.root.querySelector("[data-page='-1']").disabled = this.page === 0;
    this.root.querySelector("[data-page='1']").disabled = this.page === pages - 1;
    for (const direction of [-1, 1]) {
      this.root.querySelector(`[data-page='${direction}']`).hidden = pages === 1;
    }
    this.root.querySelector("#page-status").textContent = t(
      `${matches.length ? start + 1 : 0}–${start + visible.length} von ${matches.length} · Seite ${this.page + 1}/${pages}`,
      `${matches.length ? start + 1 : 0}–${start + visible.length} of ${matches.length} · Page ${this.page + 1}/${pages}`);
    this.root.querySelector("[data-select='all']").textContent = this.search.trim()
      ? t("Alle Suchtreffer auswählen","Select all results") : t("Alle auswählen","Select all");
    this.root.querySelector("[data-select='missing']").textContent = this.search.trim()
      ? t("Nur fehlende Suchtreffer","Missing results only") : t("Nur fehlende","Missing only");
    this.updateSubmit();
  }
  // Only shown when more than one translation service is set up.
  providerPicker() {
    const providers = this.settings?.providers || [];
    if (providers.length < 2) return "";
    return `<label>${this.t("Übersetzungsdienst", "Translation service")}
      <select id="provider">${providers.map(item =>
        `<option value="${escapeHtml(item.key)}"${this.provider === item.key ? " selected" : ""}${item.error ? " disabled" : ""}>${escapeHtml(item.name)}${item.error ? " – " + escapeHtml(item.error) : ""}</option>`).join("")}</select></label>`;
  }
  render() {
    const t = this.t.bind(this);
    const options = this.settings ? this.languages().map(code =>
      `<option value="${escapeHtml(code)}" ${this.lang===code?"selected":""}>${escapeHtml(this.label(code))}</option>`).join("") : "";
    this.root.innerHTML = `<link rel="stylesheet" href="/custom_integration_translator_assets/workspace.css">
      <article><header>${this.popup ? "" : `<button id="menu" aria-label="${t("Menü","Menu")}"><ha-icon icon="mdi:menu"></ha-icon></button>`}
      <ha-icon icon="mdi:translate"></ha-icon><h1>Custom Integration Translator</h1>
      ${this.popup ? `<button id="close" aria-label="${t("Schließen","Close")}">✕</button>` : ""}</header>
      <main>${this.error ? `<p role="alert">${escapeHtml(this.error)} <button id="retry">${t("Neu laden","Reload")}</button></p>` : ""}
      ${this.settings?.error ? `<p role="alert">${escapeHtml(this.settings.error)}</p>` : ""}
      ${this.busy ? `<p role="status">${t("Wird verarbeitet …","Working …")}</p>` : ""}
      ${this.message ? `<p role="status">${escapeHtml(this.message)}</p>` : ""}
      <fieldset ${this.busy?"disabled":""}>${this.settings ? `${this.providerPicker()}<label>${t("Zielsprache","Target language")}
        <select id="language">${this.lang ? "" : `<option disabled selected>${t("Sprache wählen","Choose language")}</option>`}${options}</select></label>
        ${!this.lang ? `<p>${t(`Die voreingestellte Sprache ist bei ${this.providerName()} nicht verfügbar. Bitte eine angebotene Sprache wählen.`,`The default language is unavailable from ${this.providerName()}. Choose an available language.`)}</p>` :
          this.item ? this.editor() : this.listView()}` : ""}</fieldset></main>
      <footer><a href="https://github.com/seb5594" target="_blank" rel="noopener noreferrer">More Developer's Home Assistant Content</a>
      <a href="https://paypal.me/seb5594" target="_blank" rel="noopener noreferrer">Support work</a><p>Made with 💖 in 🇩🇪</p></footer></article>`;
    this.updateIntegrationList();
    this.updateRows();
  }
}
if (!customElements.get("cit-workspace")) customElements.define("cit-workspace", TranslatorWorkspace);
