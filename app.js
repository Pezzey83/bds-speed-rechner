(function () {
  "use strict";

  var STORAGE_KEY = "bds-speed-sessions";
  var DURCHGAENGE = 4;
  var SCHUSS_GESAMT = DURCHGAENGE * 5; // 20

  var state = {
    waffenart: null,
    kaliber: null
  };

  var wasClamped = false;
  var clampOverage = 0;
  var editingId = null;

  var els = {};

  function $(id) { return document.getElementById(id); }

  function init() {
    els.schuetze = $("schuetze");
    els.schuetzenListe = $("schuetzen-liste");
    els.zeitInputs = Array.prototype.slice.call(document.querySelectorAll(".zeit-input"));
    els.treffer10 = $("treffer-10");
    els.treffer7 = $("treffer-7");
    els.trefferFehler = $("treffer-fehler");
    els.shotHint = $("shot-hint");
    els.resTreffer = $("res-treffer");
    els.resZeiten = $("res-zeiten");
    els.resEndergebnis = $("res-endergebnis");
    els.form = $("session-form");
    els.btnReset = $("btn-reset");
    els.tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
    els.views = Array.prototype.slice.call(document.querySelectorAll(".view"));
    els.filterSchuetze = $("filter-schuetze");
    els.verlaufListe = $("verlauf-liste");
    els.modal = $("detail-modal");
    els.modalContent = $("detail-content");
    els.modalClose = $("modal-close");
    els.modalDelete = $("modal-delete");
    els.modalEdit = $("modal-edit");
    els.sortOrder = $("sort-order");
    els.btnSave = $("btn-save");
    els.editBanner = $("edit-banner");
    els.editCancel = $("edit-cancel");

    document.querySelectorAll(".btn-group").forEach(function (group) {
      group.addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        var groupName = group.getAttribute("data-group");
        Array.prototype.forEach.call(group.children, function (b) {
          b.classList.remove("selected");
        });
        btn.classList.add("selected");
        state[groupName] = btn.getAttribute("data-value");
      });
    });

    els.zeitInputs.forEach(function (inp) {
      inp.addEventListener("input", calculate);
    });
    [els.treffer10, els.treffer7, els.trefferFehler].forEach(function (inp) {
      inp.addEventListener("input", function () {
        clampTrefferInput(inp);
        calculate();
      });
    });

    els.tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var target = tab.getAttribute("data-tab");
        els.tabs.forEach(function (t) { t.classList.toggle("active", t === tab); });
        els.views.forEach(function (v) {
          v.classList.toggle("active", v.id === "view-" + target);
        });
        if (target === "verlauf") renderVerlauf(els.filterSchuetze.value);
      });
    });

    els.form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveSession();
    });

    els.btnReset.addEventListener("click", resetForm);
    els.editCancel.addEventListener("click", resetForm);

    els.filterSchuetze.addEventListener("input", function () {
      renderVerlauf(els.filterSchuetze.value);
    });
    els.sortOrder.addEventListener("change", function () {
      renderVerlauf(els.filterSchuetze.value);
    });

    els.modalClose.addEventListener("click", closeModal);
    els.modal.querySelector(".modal-backdrop").addEventListener("click", closeModal);
    els.modalEdit.addEventListener("click", function () {
      if (!currentModalId) return;
      startEdit(currentModalId);
    });

    els.btnExport = $("btn-export");
    els.btnImport = $("btn-import");
    els.importFile = $("import-file");
    els.syncHint = $("sync-hint");

    els.btnExport.addEventListener("click", exportSessions);
    els.btnImport.addEventListener("click", function () { els.importFile.click(); });
    els.importFile.addEventListener("change", function (e) {
      var file = e.target.files[0];
      if (file) importSessions(file);
      els.importFile.value = "";
    });

    updateSchuetzenListe();
    calculate();
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function clampTrefferInput(changedInput) {
    var raw = parseInt(changedInput.value, 10);
    if (isNaN(raw) || raw < 0) {
      if (changedInput.value !== "") changedInput.value = 0;
      raw = 0;
    }

    var others = [els.treffer10, els.treffer7, els.trefferFehler]
      .filter(function (inp) { return inp !== changedInput; })
      .reduce(function (sum, inp) { return sum + (parseInt(inp.value, 10) || 0); }, 0);

    var max = SCHUSS_GESAMT - others;
    if (max < 0) max = 0;
    if (raw > max) {
      clampOverage = raw - max;
      changedInput.value = max;
      wasClamped = true;
    }
  }

  function calculate() {
    var zehner = parseInt(els.treffer10.value, 10) || 0;
    var siebener = parseInt(els.treffer7.value, 10) || 0;
    var fehler = parseInt(els.trefferFehler.value, 10) || 0;

    var ergebnisTreffer = zehner * 10 + siebener * 7;

    var zeitSummeHundertstel = 0;
    els.zeitInputs.forEach(function (inp) {
      var v = parseFloat(inp.value);
      if (!isNaN(v) && v > 0) {
        zeitSummeHundertstel += Math.round(v * 100);
      }
    });
    var ergebnisZeiten = Math.ceil(zeitSummeHundertstel / 100);

    var endergebnis = ergebnisTreffer - ergebnisZeiten;

    els.resTreffer.textContent = ergebnisTreffer;
    els.resZeiten.textContent = ergebnisZeiten;
    els.resEndergebnis.textContent = endergebnis;

    var erfasst = zehner + siebener + fehler;
    var hinweis = erfasst + " / " + SCHUSS_GESAMT + " Schüsse erfasst";
    if (wasClamped) {
      hinweis += (clampOverage > SCHUSS_GESAMT)
        ? " — zu viele Treffer, Feld automatisch verringert."
        : " — " + clampOverage + " Treffer zu viel erfasst, Feld automatisch verringert.";
    } else if (erfasst < SCHUSS_GESAMT) {
      hinweis += " — Achtung: weniger als 20 Treffer dokumentiert.";
    }
    els.shotHint.textContent = hinweis;
    els.shotHint.classList.toggle("warn", erfasst !== SCHUSS_GESAMT && !wasClamped);
    els.shotHint.classList.toggle("clamp-alert", wasClamped);
    els.shotHint.classList.remove("clamp-flash");
    if (wasClamped) {
      void els.shotHint.offsetWidth;
      els.shotHint.classList.add("clamp-flash");
    }
    wasClamped = false;

    return {
      zehner: zehner,
      siebener: siebener,
      fehler: fehler,
      zeiten: els.zeitInputs.map(function (inp) { return parseFloat(inp.value) || 0; }),
      ergebnisTreffer: ergebnisTreffer,
      ergebnisZeiten: ergebnisZeiten,
      endergebnis: endergebnis
    };
  }

  function loadSessions() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveSessions(sessions) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  }

  function updateSchuetzenListe() {
    var sessions = loadSessions();
    var names = Array.from(new Set(sessions.map(function (s) { return s.schuetze; }))).sort();
    els.schuetzenListe.innerHTML = names.map(function (n) {
      return '<option value="' + escapeHtml(n) + '">';
    }).join("");
  }

  function escapeHtml(str) {
    var div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function showSyncHint(message, isError) {
    els.syncHint.textContent = message;
    els.syncHint.classList.toggle("error", !!isError);
    els.syncHint.hidden = false;
  }

  function exportSessions() {
    var sessions = loadSessions();
    if (sessions.length === 0) {
      showSyncHint("Kein Verlauf zum Exportieren vorhanden.", true);
      return;
    }
    var blob = new Blob([JSON.stringify(sessions, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var now = new Date();
    var stamp = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    var a = document.createElement("a");
    a.href = url;
    a.download = "bds-speed-verlauf-" + stamp + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showSyncHint(sessions.length + " Einträge exportiert.", false);
  }

  function isValidSession(s) {
    return s && typeof s === "object" &&
      typeof s.id === "string" &&
      typeof s.schuetze === "string" &&
      Array.isArray(s.zeiten) &&
      typeof s.endergebnis === "number";
  }

  function importSessions(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var imported;
      try {
        imported = JSON.parse(reader.result);
      } catch (e) {
        showSyncHint("Datei konnte nicht gelesen werden (kein gültiges JSON).", true);
        return;
      }
      if (!Array.isArray(imported)) {
        showSyncHint("Datei hat kein gültiges Format.", true);
        return;
      }
      var valid = imported.filter(isValidSession);
      if (valid.length === 0) {
        showSyncHint("Keine gültigen Einträge in der Datei gefunden.", true);
        return;
      }

      var existing = loadSessions();
      var existingIds = new Set(existing.map(function (s) { return s.id; }));
      var added = 0;
      valid.forEach(function (s) {
        if (!existingIds.has(s.id)) {
          existing.push(s);
          existingIds.add(s.id);
          added++;
        }
      });

      existing.sort(function (a, b) {
        return new Date(b.datumIso) - new Date(a.datumIso);
      });

      saveSessions(existing);
      updateSchuetzenListe();
      renderVerlauf(els.filterSchuetze.value);

      var skipped = valid.length - added;
      var msg = added + " neue Einträge importiert.";
      if (skipped > 0) msg += " " + skipped + " bereits vorhanden (übersprungen).";
      showSyncHint(msg, false);
    };
    reader.onerror = function () {
      showSyncHint("Datei konnte nicht gelesen werden.", true);
    };
    reader.readAsText(file);
  }

  function saveSession() {
    var name = els.schuetze.value.trim();
    if (!name) {
      els.schuetze.focus();
      return;
    }
    if (!state.waffenart) {
      alert("Bitte Waffenart auswählen.");
      return;
    }
    if (!state.kaliber) {
      alert("Bitte Kaliber auswählen.");
      return;
    }

    var result = calculate();

    var fieldsCommon = {
      schuetze: name,
      waffenart: state.waffenart,
      kaliber: state.kaliber,
      zeiten: result.zeiten,
      zehner: result.zehner,
      siebener: result.siebener,
      fehler: result.fehler,
      ergebnisTreffer: result.ergebnisTreffer,
      ergebnisZeiten: result.ergebnisZeiten,
      endergebnis: result.endergebnis
    };

    var sessions = loadSessions();

    if (editingId) {
      var idx = sessions.findIndex(function (s) { return s.id === editingId; });
      if (idx !== -1) {
        sessions[idx] = Object.assign({}, sessions[idx], fieldsCommon);
      }
      saveSessions(sessions);
    } else {
      var now = new Date();
      var session = Object.assign({
        id: "s" + now.getTime() + Math.random().toString(36).slice(2, 7),
        datumIso: now.toISOString(),
        datumLabel: formatDateTime(now)
      }, fieldsCommon);
      sessions.unshift(session);
      saveSessions(sessions);
    }

    updateSchuetzenListe();
    resetForm();

    els.tabs.forEach(function (t) { t.classList.toggle("active", t.getAttribute("data-tab") === "verlauf"); });
    els.views.forEach(function (v) { v.classList.toggle("active", v.id === "view-verlauf"); });
    renderVerlauf(els.filterSchuetze.value);
  }

  function formatDateTime(d) {
    var dd = String(d.getDate()).padStart(2, "0");
    var mm = String(d.getMonth() + 1).padStart(2, "0");
    var yyyy = d.getFullYear();
    var hh = String(d.getHours()).padStart(2, "0");
    var min = String(d.getMinutes()).padStart(2, "0");
    return dd + "." + mm + "." + yyyy + ", " + hh + ":" + min;
  }

  function resetForm() {
    els.schuetze.value = "Jud";
    els.zeitInputs.forEach(function (inp) { inp.value = ""; });
    els.treffer10.value = "";
    els.treffer7.value = "";
    els.trefferFehler.value = "";
    state.waffenart = null;
    state.kaliber = null;
    document.querySelectorAll(".btn-group button.selected").forEach(function (b) {
      b.classList.remove("selected");
    });
    editingId = null;
    els.editBanner.hidden = true;
    els.btnSave.textContent = "Speichern";
    calculate();
  }

  function selectButton(groupName, value) {
    var group = document.querySelector('[data-group="' + groupName + '"]');
    if (!group || value == null) return;
    Array.prototype.forEach.call(group.children, function (b) { b.classList.remove("selected"); });
    var btn = group.querySelector('[data-value="' + value + '"]');
    if (btn) { btn.classList.add("selected"); state[groupName] = value; }
  }

  function renderVerlauf(filter) {
    var sessions = loadSessions();
    var gesamt = sessions.length;
    var gefiltert = false;
    if (filter && filter.trim()) {
      var f = filter.trim().toLowerCase();
      gefiltert = true;
      sessions = sessions.filter(function (s) {
        return s.schuetze.toLowerCase().indexOf(f) !== -1;
      });
    }

    var sortMode = els.sortOrder.value;
    if (sortMode === "ergebnis-desc") {
      sessions.sort(function (a, b) { return b.endergebnis - a.endergebnis; });
    } else if (sortMode === "ergebnis-asc") {
      sessions.sort(function (a, b) { return a.endergebnis - b.endergebnis; });
    } else {
      sessions.sort(function (a, b) { return new Date(b.datumIso) - new Date(a.datumIso); });
    }

    if (sessions.length === 0) {
      var leerText = (gefiltert && gesamt > 0)
        ? "Kein Schütze gefunden."
        : "Noch keine Einträge.";
      els.verlaufListe.innerHTML = '<div class="verlauf-empty">' + leerText + '</div>';
      return;
    }

    els.verlaufListe.innerHTML = sessions.map(function (s) {
      return (
        '<div class="verlauf-item" data-id="' + s.id + '">' +
          '<div class="vi-left">' +
            '<span class="vi-name">' + escapeHtml(s.schuetze) + '</span>' +
            '<span class="vi-meta">' + s.datumLabel + ' · ' + escapeHtml(s.waffenart) + ' · ' + escapeHtml(s.kaliber) + '</span>' +
          '</div>' +
          '<div class="vi-score">' + s.endergebnis + '</div>' +
        '</div>'
      );
    }).join("");

    Array.prototype.forEach.call(els.verlaufListe.querySelectorAll(".verlauf-item"), function (item) {
      item.addEventListener("click", function () {
        openModal(item.getAttribute("data-id"));
      });
    });
  }

  var currentModalId = null;

  function startEdit(id) {
    var sessions = loadSessions();
    var s = sessions.find(function (x) { return x.id === id; });
    if (!s) return;

    resetForm();
    editingId = id;

    els.schuetze.value = s.schuetze;
    selectButton("waffenart", s.waffenart);
    selectButton("kaliber", s.kaliber);

    s.zeiten.forEach(function (z, i) {
      if (els.zeitInputs[i]) els.zeitInputs[i].value = z > 0 ? z : "";
    });
    els.treffer10.value = s.zehner || "";
    els.treffer7.value = s.siebener || "";
    els.trefferFehler.value = s.fehler || "";

    calculate();

    els.editBanner.hidden = false;
    els.btnSave.textContent = "Änderungen speichern";

    closeModal();
    els.tabs.forEach(function (t) { t.classList.toggle("active", t.getAttribute("data-tab") === "neu"); });
    els.views.forEach(function (v) { v.classList.toggle("active", v.id === "view-neu"); });
    window.scrollTo(0, 0);
  }

  function openModal(id) {
    var sessions = loadSessions();
    var s = sessions.find(function (x) { return x.id === id; });
    if (!s) return;
    currentModalId = id;

    var zeitenRows = s.zeiten.map(function (z, i) {
      return '<div class="detail-row"><span>Zeit ' + (i + 1) + '</span><span>' + z.toFixed(2).replace(".", ",") + ' s</span></div>';
    }).join("");

    els.modalContent.innerHTML =
      '<div class="detail-row"><span>Schütze</span><span>' + escapeHtml(s.schuetze) + '</span></div>' +
      '<div class="detail-row"><span>Datum</span><span>' + s.datumLabel + '</span></div>' +
      '<div class="detail-row"><span>Waffenart</span><span>' + escapeHtml(s.waffenart) + '</span></div>' +
      '<div class="detail-row"><span>Kaliber</span><span>' + escapeHtml(s.kaliber) + '</span></div>' +
      zeitenRows +
      '<div class="detail-row"><span>10er-Treffer</span><span>' + s.zehner + '</span></div>' +
      '<div class="detail-row"><span>7er-Treffer</span><span>' + s.siebener + '</span></div>' +
      '<div class="detail-row"><span>Fehler</span><span>' + s.fehler + '</span></div>' +
      '<div class="detail-row"><span>Ergebnis der Treffer</span><span>' + s.ergebnisTreffer + '</span></div>' +
      '<div class="detail-row"><span>Ergebnis der Zeiten</span><span>' + s.ergebnisZeiten + '</span></div>' +
      '<div class="detail-row highlight"><span>Endergebnis</span><strong>' + s.endergebnis + '</strong></div>';

    els.modal.hidden = false;
  }

  function closeModal() {
    els.modal.hidden = true;
    currentModalId = null;
  }

  els_ready(function () {
    $("modal-delete") && $("modal-delete").addEventListener("click", function () {
      if (!currentModalId) return;
      if (!confirm("Diesen Eintrag wirklich löschen?")) return;
      var sessions = loadSessions().filter(function (s) { return s.id !== currentModalId; });
      saveSessions(sessions);
      closeModal();
      updateSchuetzenListe();
      renderVerlauf(els.filterSchuetze.value);
    });
  });

  function els_ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  els_ready(init);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("service-worker.js").catch(function () {});
    });
  }
})();
