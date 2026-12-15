"use strict";

const DATA_URL = "data/pancha-pakshi.json";

const state = {
  bird: localStorage.getItem("patchi.bird") || "owl",
  paksha: localStorage.getItem("patchi.paksha") || "auto",
  now: new Date()
};

let data;

const $ = (selector) => document.querySelector(selector);

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatClock(date) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

function minutesOfDay(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function positiveModulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

function lunarPakshaFor(date) {
  // Mean synodic month calculation: suitable for a helpful UI default, not
  // a replacement for a location-specific Panchang/tithi calculation.
  const synodicMonth = 29.530588853;
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14);
  const lunarAge = positiveModulo((date.getTime() - knownNewMoon) / 86400000, synodicMonth);
  const bright = lunarAge < synodicMonth / 2;
  let phaseName;
  if (lunarAge < 1.85 || lunarAge >= 28.53) phaseName = "New moon · அமாவாசை";
  else if (lunarAge < 7.38) phaseName = "Waxing crescent";
  else if (lunarAge < 9.23) phaseName = "First quarter";
  else if (lunarAge < 14.77) phaseName = "Waxing gibbous";
  else if (lunarAge < 16.61) phaseName = "Full moon · பௌர்ணமி";
  else if (lunarAge < 22.15) phaseName = "Waning gibbous";
  else if (lunarAge < 23.99) phaseName = "Third quarter";
  else phaseName = "Waning crescent";
  return {
    id: bright ? "poorva" : "amara",
    bright,
    age: lunarAge,
    phaseName
  };
}

function phaseFor(date) {
  const minutes = minutesOfDay(date);
  return minutes >= 360 && minutes < 1080 ? "day" : "night";
}

function currentBandFor(date) {
  const phase = phaseFor(date);
  const minutes = minutesOfDay(date);
  const start = phase === "day" ? 360 : 1080;
  const elapsed = phase === "day"
    ? minutes - start
    : minutes >= start ? minutes - start : minutes + 1440 - start;
  const index = Math.min(4, Math.floor(elapsed / 144));
  const band = data.timeBands[phase][index];
  const minutesRemaining = (index + 1) * 144 - elapsed;
  return { phase, index, band, minutesRemaining };
}

function actualBandLabel(phase, index) {
  const base = phase === "day" ? 360 : 1080;
  const start = (base + index * 144) % 1440;
  const end = (base + (index + 1) * 144) % 1440;
  const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return `${clock(start)}–${clock(end)}`;
}

function selectedPaksha() {
  const id = state.paksha === "auto" ? lunarPakshaFor(state.now).id : state.paksha;
  return data.pakshas[id];
}

function selectedBird() {
  return selectedPaksha().birds[state.bird];
}

function selectedBirdBase() {
  return data.birds[state.bird];
}

function currentGroup(paksha, date) {
  const day = date.getDay();
  return Object.entries(paksha.weekGroups).find(([, group]) => group.days.includes(day));
}

function currentRulingBird(paksha, phase, date) {
  const weekdayTamil = data.weekdays[String(date.getDay())].tamil;
  return Object.entries(paksha.rulingBird[phase]).find(([, days]) => days.includes(weekdayTamil));
}

function renderPakshaControls(estimated) {
  document.querySelectorAll("[data-paksha]").forEach((button) => {
    const active = button.dataset.paksha === state.paksha;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const chosen = state.paksha === "auto" ? estimated : data.pakshas[state.paksha];
  $("#auto-paksha-tamil").textContent = chosen.tamil;
  $("#auto-paksha-english").textContent = `${chosen.halfEnglish} · ${state.paksha === "auto" ? "Estimate" : "Manual"}`;
  $("#paksha-mode").textContent = state.paksha === "auto" ? "Estimated" : "Manual";
  $("#auto-paksha-note").textContent = state.paksha === "auto"
    ? `${estimated.phaseName} · estimated lunar age ${estimated.age.toFixed(1)} days`
    : `Manual selection · automatic estimate: ${estimated.tamil}`;
}

function renderBirdPicker() {
  const picker = $("#bird-picker");
  picker.innerHTML = Object.entries(data.birds).map(([id, bird]) => `
    <button class="bird-option ${id === state.bird ? "is-active" : ""}" data-bird="${id}" type="button" aria-pressed="${id === state.bird}">
      <span class="bird-emoji" aria-hidden="true">${bird.emoji}</span>
      <span class="bird-name">${bird.tamil}<small>${bird.english}</small></span>
    </button>
  `).join("");

  picker.querySelectorAll("[data-bird]").forEach((button) => {
    button.addEventListener("click", () => {
      state.bird = button.dataset.bird;
      localStorage.setItem("patchi.bird", state.bird);
      render();
    });
  });
}

function renderCurrent(paksha, bird, birdBase, timing, group, date) {
  const lunar = lunarPakshaFor(date);
  const activity = bird.schedule[group[0]][timing.phase][timing.index];
  const activityInfo = data.activities[activity];
  const weekday = data.weekdays[String(date.getDay())];
  const ruler = currentRulingBird(paksha, timing.phase, date);
  const rulerBase = ruler ? data.birds[ruler[0]] : null;
  const selectedIsRuler = ruler && ruler[0] === state.bird;

  $("#header-time").textContent = formatClock(date);
  $("#moon-symbol").textContent = (state.paksha === "auto" ? lunar.bright : state.paksha === "poorva") ? "◐" : "◑";
  renderPakshaControls(lunar);
  $("#phase-chip").textContent = timing.phase === "day" ? "பகல் · Day" : "இரவு · Night";
  $("#now-bird-emoji").textContent = birdBase.emoji;
  $("#now-bird-tamil").textContent = birdBase.tamil;
  $("#now-bird-english").textContent = birdBase.english;
  $("#current-activity-tamil").textContent = activity;
  $("#current-activity-english").textContent = activityInfo.english;
  $("#current-slot").textContent = `${actualBandLabel(timing.phase, timing.index)} · ${timing.band.label}`;
  $("#current-countdown").textContent = `${timing.minutesRemaining} min`;
  $("#today-label").textContent = `${weekday.tamil} · ${weekday.english}`;
  $("#today-date").textContent = `${formatDate(date)} · ${formatClock(date)}`;
  $("#ruling-bird-label").textContent = rulerBase ? `${rulerBase.tamil} · ${rulerBase.english}` : "—";
  $("#ruling-bird-note").textContent = selectedIsRuler
    ? "Your selected bird is ruling now"
    : `${timing.phase === "day" ? "Day" : "Night"} ruling bird for ${weekday.english}`;

  $("#table-context").textContent = `${group[1].tamil} · ${weekday.english}`;
}

function renderSchedule(paksha, bird, timing) {
  const tbody = $("#schedule-table tbody");
  const rows = [
    { key: "day", tamil: "பகல்", english: "Day" },
    { key: "night", tamil: "இரவு", english: "Night" }
  ];

  tbody.innerHTML = rows.map((row) => {
    const activities = bird.schedule[currentGroup(paksha, state.now)[0]][row.key];
    const cells = activities.map((activity, index) => {
      const isCurrent = row.key === timing.phase && index === timing.index;
      const gloss = data.activities[activity].english;
      return `<td class="${isCurrent ? "current-cell" : ""}" ${isCurrent ? 'aria-current="time"' : ""}><strong>${escapeHtml(activity)}</strong><span class="activity-gloss">${escapeHtml(gloss)}</span></td>`;
    }).join("");
    return `<tr><td><strong>${row.tamil}</strong><span class="activity-gloss">${row.english}</span></td>${cells}</tr>`;
  }).join("");
}

function renderProfile(paksha, bird, birdBase) {
  const label = `${birdBase.tamil} <span>${birdBase.english}</span>`;
  $("#selection-caption").textContent = `${birdBase.tamil} · ${birdBase.english}`;
  $("#profile-title").innerHTML = label;
  $("#profile-emoji").textContent = birdBase.emoji;

  const attributes = [
    ["பெயர் முதல் அக்ஷரம்", "Initials", bird.initials],
    ["படுபக்ஷி வாரம்", "Ruling days", bird.rulingDays],
    ["நிறம்", "Colour", bird.color],
    ["ஜாதி", "Caste", bird.caste],
    ["திக்கு", "Direction", bird.direction]
  ];
  $("#attribute-grid").innerHTML = attributes.map(([tamil, english, value]) => `
    <div><dt>${tamil}<small> · ${english}</small></dt><dd>${escapeHtml(value)}</dd></div>
  `).join("");
  $("#enemies").textContent = bird.enemies.join(" · ");
  $("#friends").textContent = bird.friends.join(" · ");
  $("#nakshatras").textContent = bird.nakshatras;
}

function renderMicro(paksha) {
  const micro = paksha.microDurations;
  const phaseLabels = { day: "பகல் · Day", night: "இரவு · Night" };
  $("#micro-tables").innerHTML = Object.entries(micro).map(([phase, values]) => `
    <table class="micro-table">
      <caption>${phaseLabels[phase]}</caption>
      <tbody>${Object.entries(values).map(([activity, minutes]) => `
        <tr><td>${escapeHtml(activity)}</td><td>${minutes} min</td></tr>
      `).join("")}</tbody>
    </table>
  `).join("");
}

function render() {
  const paksha = selectedPaksha();
  const bird = selectedBird();
  const birdBase = selectedBirdBase();
  const timing = currentBandFor(state.now);
  const group = currentGroup(paksha, state.now);

  document.documentElement.dataset.phase = timing.phase;

  renderBirdPicker();
  renderCurrent(paksha, bird, birdBase, timing, group, state.now);
  renderSchedule(paksha, bird, timing);
  renderProfile(paksha, bird, birdBase);
  renderMicro(paksha);
}

async function init() {
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`Could not load ${DATA_URL}: ${response.status}`);
    }
    data = await response.json();
    if (!data.birds[state.bird]) state.bird = "owl";
    if (!["auto", "poorva", "amara"].includes(state.paksha)) state.paksha = "auto";
    document.querySelectorAll("[data-paksha]").forEach((button) => {
      button.addEventListener("click", () => {
        state.paksha = button.dataset.paksha;
        localStorage.setItem("patchi.paksha", state.paksha);
        render();
      });
    });
    render();
    window.setInterval(() => {
      state.now = new Date();
      render();
    }, 1000);
  } catch (error) {
    console.error(error);
    document.querySelector("main").innerHTML = `
      <section class="panel source-note">
        <div class="source-note-icon" aria-hidden="true">!</div>
        <div><h2>Reference could not load</h2><p>Run this folder through a local web server or publish it with GitHub Pages so the data file can be loaded.</p></div>
      </section>
    `;
  }
}

init();
