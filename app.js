// Blind typing trainer – Wikipedia powered

// ------------------------
// DOM references
// ------------------------
const wikiInput = document.getElementById("wikiInput");
const loadArticleBtn = document.getElementById("loadArticleBtn");
const useSampleBtn = document.getElementById("useSampleBtn");
const articleStatus = document.getElementById("articleStatus");

const chunkSizeRange = document.getElementById("chunkSizeRange");
const chunkSizeLabel = document.getElementById("chunkSizeLabel");
const blindModeToggle = document.getElementById("blindModeToggle");
const autoAdvanceToggle = document.getElementById("autoAdvanceToggle");
const timeSelect = document.getElementById("timeSelect");

const startSessionBtn = document.getElementById("startSessionBtn");
const restartChunkBtn = document.getElementById("restartChunkBtn");
const nextChunkBtn = document.getElementById("nextChunkBtn");

const focusTypingBtn = document.getElementById("focusTypingBtn");
const focusHeatmapBtn = document.getElementById("focusHeatmapBtn");
const practiceWorstKeysBtn = document.getElementById("practiceWorstKeysBtn");
const worstKeysMeta = document.getElementById("worstKeysMeta");

const articleTitleBadge = document.getElementById("articleTitleBadge");
const chunkIndexBadge = document.getElementById("chunkIndexBadge");

const wpmDisplay = document.getElementById("wpmDisplay");
const accuracyDisplay = document.getElementById("accuracyDisplay");
const charsDisplay = document.getElementById("charsDisplay");
const timeDisplay = document.getElementById("timeDisplay");

const progressPercentLabel = document.getElementById("progressPercentLabel");
const progressBarInner = document.getElementById("progressBarInner");

const referenceTextEl = document.getElementById("referenceText");
const toggleReferenceBtn = document.getElementById("toggleReferenceBtn");
const visibilityBadge = document.getElementById("visibilityBadge");

const typingInput = document.getElementById("typingInput");
const clearInputBtn = document.getElementById("clearInputBtn");
const feedbackLine = document.getElementById("feedbackLine");

const keyboardHeatmap = document.getElementById("keyboardHeatmap");

// Modal Refs
const resultsModal = document.getElementById("resultsModal");
const resWpm = document.getElementById("resWpm");
const resAcc = document.getElementById("resAcc");
const resRaw = document.getElementById("resRaw");
const resChars = document.getElementById("resChars");
const resInsight = document.getElementById("resInsight");
const modalRestartBtn = document.getElementById("modalRestartBtn");
const modalCloseBtn = document.getElementById("modalCloseBtn");

// ------------------------
// State
// ------------------------
let fullArticleText = "";
let articleTitle = "";
let chunks = [];
let currentChunkIndex = -1;
let sessionActive = false;

let sessionStartTime = null;
let totalCharsTyped = 0;
let totalErrors = 0;
let totalCharsTarget = 0;

// Timer State
let timeLimit = 60; // seconds, 0 = endless
let timeLeft = 60;
let timerInterval = null;

let keyStats = {}; // { key: { presses, errors } }

const KEY_LAYOUT = [
	["Esc", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "Back"],
	["Tab", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]", "\\"],
	["Caps", "A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'", "Enter"],
	["Shift", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/", "Shift"],
	["Space"],
];

// ------------------------
// Utility functions
// ------------------------
function setStatus(message, type = "muted") {
	articleStatus.textContent = message;
	articleStatus.classList.remove(
		"bt-status-muted",
		"bt-status-ok",
		"bt-status-warn"
	);
	articleStatus.classList.add(
		type === "ok"
			? "bt-status-ok"
			: type === "warn"
			? "bt-status-warn"
			: "bt-status-muted"
	);
}

function parseWikipediaTitle(input) {
	input = input.trim();
	if (!input) return null;

	try {
		if (input.startsWith("http")) {
			const url = new URL(input);
			const parts = url.pathname.split("/");
			const idx = parts.indexOf("wiki");
			if (idx !== -1 && parts[idx + 1]) {
				return decodeURIComponent(parts[idx + 1].replace(/_/g, " "));
			}
		}
		return input;
	} catch {
		return input;
	}
}

function splitIntoChunks(text, approxLength) {
	const sentences = text
		.split(/(?<=[.!?])\s+/)
		.map((s) => s.trim())
		.filter((s) => s.length > 0);
	const result = [];
	let current = "";

	for (const sentence of sentences) {
		if (
			(current + " " + sentence).trim().length > approxLength &&
			current.length > 0
		) {
			result.push(current.trim());
			current = sentence;
		} else {
			current = current ? current + " " + sentence : sentence;
		}
	}
	if (current.trim().length > 0) {
		result.push(current.trim());
	}
	return result;
}

function normaliseKeyForStats(ch) {
	if (!ch) return null;
	let c = ch;
	if (c.length !== 1) return null;
	if (c >= "a" && c <= "z") c = c.toUpperCase();
	return c;
}

function ensureKeyStatsKey(k) {
	if (!keyStats[k]) {
		keyStats[k] = { presses: 0, errors: 0 };
	}
}

// ------------------------
// Keyboard heatmap rendering
// ------------------------
function buildKeyboard() {
	keyboardHeatmap.innerHTML = "";
	KEY_LAYOUT.forEach((row) => {
		const rowDiv = document.createElement("div");
		rowDiv.className = "bt-keyboard-row";
		row.forEach((label) => {
			const keyDiv = document.createElement("div");
			let keyId = label;

			keyDiv.classList.add("bt-key");

			if (label === "Tab") keyDiv.classList.add("bt-key--tab");
			if (label === "Caps") keyDiv.classList.add("bt-key--caps");
			if (label === "Shift") keyDiv.classList.add("bt-key--shift");
			if (label === "Enter") keyDiv.classList.add("bt-key--enter");
			if (label === "Space") keyDiv.classList.add("bt-key--space");

			if (label === "Space") keyId = " ";
			if (label === "Back") keyId = "Backspace";

			keyDiv.dataset.keyId = keyId;
			keyDiv.textContent = label;
			keyboardHeatmap.appendChild(rowDiv);
			rowDiv.appendChild(keyDiv);
		});
	});
}

function updateKeyboardHeatmap() {
	const keys = keyboardHeatmap.querySelectorAll(".bt-key");
	keys.forEach((el) => {
		const keyId = el.dataset.keyId;
		let statKey = keyId;

		if (statKey && statKey.length === 1 && statKey >= "a" && statKey <= "z") {
			statKey = statKey.toUpperCase();
		}

		el.classList.remove("bt-key--hot", "bt-key--warm", "bt-key--cool");

		if (!keyStats[statKey] || keyStats[statKey].errors === 0) {
			el.classList.add("bt-key--cool");
			return;
		}

		const errors = keyStats[statKey].errors;

		if (errors >= 8) {
			el.classList.add("bt-key--hot");
		} else if (errors >= 3) {
			el.classList.add("bt-key--warm");
		} else {
			el.classList.add("bt-key--cool");
		}
	});
}

function flashKeyOnKeyboard(event) {
	const { key } = event;
	let lookup = key;

	if (key === " ") lookup = " ";
	if (key === "Backspace") lookup = "Backspace";

	const keyEl = keyboardHeatmap.querySelector(
		`[data-key-id="${CSS.escape(lookup)}"]`
	);
	if (!keyEl) return;

	keyEl.classList.add("bt-key--active");
	setTimeout(() => keyEl.classList.remove("bt-key--active"), 60);
}

// ------------------------
// Fetch Wikipedia content
// ------------------------
async function fetchWikipediaArticle(title) {
	const encodedTitle = encodeURIComponent(title.replace(/ /g, "_"));
	const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodedTitle}`;

	const res = await fetch(endpoint);
	if (!res.ok) {
		throw new Error(`Wikipedia responded with ${res.status}`);
	}

	const data = await res.json();

	if (
		data.extract &&
		typeof data.extract === "string" &&
		data.extract.trim().length > 0
	) {
		return data.extract;
	}
	if (data.description) return data.description;
	if (data.title) return data.title;
	throw new Error("Article has no extract text");
}

// ------------------------
// Session handling
// ------------------------
function resetSession() {
	clearInterval(timerInterval);
	sessionActive = false;
	currentChunkIndex = -1;
	chunks = [];
	fullArticleText = "";
	articleTitle = "";
	sessionStartTime = null;
	totalCharsTyped = 0;
	totalErrors = 0;
	totalCharsTarget = 0;
	keyStats = {};

	// Reset timer visual
	timeLimit = parseInt(timeSelect.value, 10);
	timeLeft = timeLimit;
	updateTimeDisplay(0);

	typingInput.value = "";
	typingInput.disabled = true;

	referenceTextEl.textContent = "Load an article and start a session to begin.";
	feedbackLine.textContent = "Press “Start session” to unlock typing.";
	feedbackLine.classList.remove("bt-status-ok", "bt-status-warn");
	feedbackLine.classList.add("bt-status-muted");

	articleTitleBadge.textContent = "No article loaded";
	chunkIndexBadge.textContent = "Chunk – / –";

	wpmDisplay.textContent = "0";
	accuracyDisplay.textContent = "100%";
	charsDisplay.textContent = "0 / 0";
	progressPercentLabel.textContent = "0%";
	progressBarInner.style.width = "0%";

	startSessionBtn.disabled = true;
	restartChunkBtn.disabled = true;
	nextChunkBtn.disabled = true;
	practiceWorstKeysBtn.disabled = true;
	worstKeysMeta.textContent = "Not enough data yet. Type a bit first.";
	worstKeysMeta.classList.add("bt-status-muted");

	updateKeyboardHeatmap();
}

function startSession() {
	if (!fullArticleText || chunks.length === 0) {
		setStatus("Load an article first.", "warn");
		return;
	}
	sessionActive = true;
	sessionStartTime = performance.now();
	totalCharsTyped = 0;
	totalErrors = 0;
	totalCharsTarget = fullArticleText.length;

	// Timer Logic
	timeLimit = parseInt(timeSelect.value, 10);
	timeLeft = timeLimit;

	if (timerInterval) clearInterval(timerInterval);

	if (timeLimit > 0) {
		timerInterval = setInterval(() => {
			timeLeft--;
			updateStatsDisplays(); // Updates the time readout
			if (timeLeft <= 0) {
				finishSession();
			}
		}, 1000);
	} else {
		// Endless mode updates time via updateStatsDisplays calc
		timerInterval = setInterval(() => {
			updateStatsDisplays();
		}, 1000);
	}

	currentChunkIndex = 0;
	loadCurrentChunkIntoUI();

	typingInput.disabled = false;
	typingInput.focus();
	typingInput.value = "";

	startSessionBtn.disabled = true;
	restartChunkBtn.disabled = false;
	nextChunkBtn.disabled = false;

	feedbackLine.textContent = "Type the text above as precisely as you can.";
	feedbackLine.classList.remove("bt-status-muted", "bt-status-warn");
	feedbackLine.classList.add("bt-status-ok");

	updateStatsDisplays();
	updateKeyboardHeatmap();
}

function finishSession() {
	clearInterval(timerInterval);
	sessionActive = false;
	typingInput.disabled = true;
	feedbackLine.textContent = "Session time expired!";
	feedbackLine.classList.remove("bt-status-ok");
	feedbackLine.classList.add("bt-status-warn");
	calculateAndShowResults();
}

function loadCurrentChunkIntoUI() {
	if (currentChunkIndex < 0 || currentChunkIndex >= chunks.length) {
		// End of article logic
		referenceTextEl.textContent = "No more chunks. Session finished.";
		chunkIndexBadge.textContent = `Chunk ${chunks.length} / ${chunks.length}`;
		feedbackLine.textContent = "You have completed all chunks.";
		feedbackLine.classList.remove("bt-status-muted");
		feedbackLine.classList.add("bt-status-ok");
		sessionActive = false;
		typingInput.disabled = true;
		clearInterval(timerInterval);
		calculateAndShowResults();
		return;
	}

	const chunk = chunks[currentChunkIndex];
	renderReferenceHighlight(chunk, "");
	chunkIndexBadge.textContent = `Chunk ${currentChunkIndex + 1} / ${
		chunks.length
	}`;
	typingInput.value = "";
	updateStatsDisplays();
	updateProgress();
}

function updateProgress() {
	const articlesCharsSoFar = chunks
		.slice(0, currentChunkIndex)
		.reduce((acc, c) => acc + c.length, 0);
	const progress = totalCharsTarget
		? Math.min(
				100,
				((articlesCharsSoFar + typingInput.value.length) / totalCharsTarget) *
					100
		  )
		: 0;
	progressBarInner.style.width = `${progress.toFixed(1)}%`;
	progressPercentLabel.textContent = `${progress.toFixed(1)}%`;
}

// Build coloured reference text based on typed input
function renderReferenceHighlight(reference, typed) {
	let resultHtml = "";
	for (let i = 0; i < reference.length; i++) {
		const refChar = reference[i];
		const typedChar = typed[i];

		let cls = "bt-ref-pending";
		if (typedChar === undefined) {
			cls = "bt-ref-pending";
		} else if (typedChar === refChar) {
			cls = "bt-ref-correct";
		} else {
			cls = "bt-ref-error";
		}
		const escaped =
			refChar === "<"
				? "&lt;"
				: refChar === ">"
				? "&gt;"
				: refChar === "&"
				? "&amp;"
				: refChar === " "
				? " "
				: refChar;
		resultHtml += `<span class="${cls}">${escaped}</span>`;
	}
	referenceTextEl.innerHTML = resultHtml;
}

// ------------------------
// Typing logic & stats
// ------------------------
function updateStatsDisplays() {
	const now = performance.now();
	let elapsedSec = 0;
	let elapsedMin = 0;

	if (timeLimit > 0) {
		// Countdown mode
		elapsedSec = timeLimit - timeLeft;
		elapsedMin = elapsedSec / 60;
		updateTimeDisplay(timeLeft); // Show remaining
	} else {
		// Endless mode
		if (sessionStartTime) {
			const ms = now - sessionStartTime;
			elapsedSec = ms / 1000;
			elapsedMin = ms / 60000;
			updateTimeDisplay(elapsedSec); // Show elapsed
		}
	}

	const grossWpm = elapsedMin > 0 ? totalCharsTyped / 5 / elapsedMin : 0;
	const accuracy =
		totalCharsTyped > 0
			? ((totalCharsTyped - totalErrors) / totalCharsTyped) * 100
			: 100;

	wpmDisplay.textContent = grossWpm.toFixed(1);
	accuracyDisplay.textContent = `${Math.max(0, accuracy).toFixed(1)}%`;
	charsDisplay.textContent = `${totalCharsTyped} / ${totalCharsTarget}`;
}

function updateTimeDisplay(val) {
	const m = Math.floor(val / 60);
	const s = Math.floor(val % 60);
	timeDisplay.textContent = `${m}:${s.toString().padStart(2, "0")}`;
}

function handleTypingInput(e) {
	if (!sessionActive) return;
	const chunk = chunks[currentChunkIndex] || "";
	const typed = typingInput.value;

	const inputEvent = e;
	const addedChar = inputEvent.data;

	if (addedChar && addedChar.length === 1) {
		const norm = normaliseKeyForStats(addedChar);
		if (norm) {
			ensureKeyStatsKey(norm);
			keyStats[norm].presses += 1;
		}
		totalCharsTyped += 1;

		const idx = typed.length - 1;
		if (chunk[idx] !== undefined && typed[idx] !== chunk[idx]) {
			const expectedNorm = normaliseKeyForStats(chunk[idx]);
			if (expectedNorm) {
				ensureKeyStatsKey(expectedNorm);
				keyStats[expectedNorm].errors += 1;
			}
			totalErrors += 1;
		}
	}

	renderReferenceHighlight(chunk, typed);
	updateStatsDisplays();
	updateKeyboardHeatmap();
	updateProgress();

	if (typed.length === chunk.length && typed === chunk) {
		feedbackLine.textContent = "Perfect. Chunk complete.";
		feedbackLine.classList.remove("bt-status-muted", "bt-status-warn");
		feedbackLine.classList.add("bt-status-ok");

		if (autoAdvanceToggle.checked) {
			currentChunkIndex += 1;
			loadCurrentChunkIntoUI();
		}
	} else if (typed.length >= chunk.length && typed !== chunk) {
		feedbackLine.textContent = "You exceeded the chunk length.";
		feedbackLine.classList.remove("bt-status-muted", "bt-status-ok");
		feedbackLine.classList.add("bt-status-warn");
	} else {
		feedbackLine.textContent = "Type carefully.";
		feedbackLine.classList.remove("bt-status-warn");
		feedbackLine.classList.add("bt-status-ok");
	}

	updateWorstKeysMeta();
}

// ------------------------
// Results Modal Logic
// ------------------------
function calculateAndShowResults() {
	// Calc final stats
	const accuracy =
		totalCharsTyped > 0
			? ((totalCharsTyped - totalErrors) / totalCharsTyped) * 100
			: 100;

	let elapsedMin = 0;
	if (timeLimit > 0) {
		elapsedMin = (timeLimit - timeLeft) / 60;
		if (elapsedMin <= 0) elapsedMin = timeLimit / 60; // if it ran out perfectly
	} else {
		const now = performance.now();
		elapsedMin = (now - sessionStartTime) / 60000;
	}
	if (elapsedMin <= 0) elapsedMin = 0.01;

	const rawWpm = Math.round(totalCharsTyped / 5 / elapsedMin);
	const netWpm = Math.max(0, rawWpm - Math.round(totalErrors / elapsedMin));

	// Populate Modal
	resWpm.textContent = netWpm;
	resAcc.textContent = `${accuracy.toFixed(1)}%`;
	resRaw.textContent = rawWpm;
	resChars.textContent = totalCharsTyped;

	// Insight
	let insight = "";
	const sortedErrors = Object.entries(keyStats)
		.filter(([k, v]) => v.errors > 0)
		.sort((a, b) => b[1].errors - a[1].errors);

	if (accuracy === 100) {
		insight =
			"Flawless victory. Your accuracy is impeccable. Try increasing your speed.";
	} else if (accuracy < 85) {
		insight = "Accuracy is low. Slow down. Precision leads to speed.";
	} else if (sortedErrors.length > 0) {
		const [worstKey, stats] = sortedErrors[0];
		insight = `Your biggest hurdle is the '${worstKey}' key (${stats.errors} misses). Focus on finger placement for this key.`;
	} else {
		insight = "Solid performance. Maintain this rhythm.";
	}
	resInsight.textContent = insight;

	resultsModal.classList.remove("hidden");
}

modalCloseBtn.addEventListener("click", () => {
	resultsModal.classList.add("hidden");
});

modalRestartBtn.addEventListener("click", () => {
	resultsModal.classList.add("hidden");
	resetSession();
	startSession();
});

// ------------------------
// Standard Event Wiring
// ------------------------
function restartChunk() {
	if (!sessionActive || currentChunkIndex < 0) return;
	typingInput.value = "";
	const chunk = chunks[currentChunkIndex] || "";
	renderReferenceHighlight(chunk, "");
	updateProgress();
	feedbackLine.textContent = "Chunk restarted.";
	feedbackLine.classList.add("bt-status-ok");
}

function nextChunk() {
	if (!sessionActive) return;
	currentChunkIndex += 1;
	loadCurrentChunkIntoUI();
}

function getWorstKeys(limit = 5) {
	const entries = Object.entries(keyStats)
		.filter(([k, v]) => v.errors > 0)
		.sort((a, b) => b[1].errors - a[1].errors);
	return entries.slice(0, limit);
}

function updateWorstKeysMeta() {
	const worst = getWorstKeys(5);
	if (worst.length === 0) {
		practiceWorstKeysBtn.disabled = true;
		worstKeysMeta.textContent = "Not enough data yet. Type a bit first.";
		worstKeysMeta.classList.add("bt-status-muted");
		return;
	}
	practiceWorstKeysBtn.disabled = false;
	const formatted = worst.map(([k, v]) => `${k} (${v.errors})`).join(", ");
	worstKeysMeta.textContent = `Top error keys: ${formatted}`;
	worstKeysMeta.classList.remove("bt-status-muted");
	worstKeysMeta.classList.add("bt-status-ok");
}

function generateWorstKeysDrill() {
	const worst = getWorstKeys(5);
	if (worst.length === 0) return;

	// Keep keys in an array to preserve individual items
	const keys = worst.map(([k]) => (k === " " ? " " : k));
	let drillText = "";

	for (let i = 0; i < 40; i++) {
		const idx = Math.floor(Math.random() * keys.length);
		let char = keys[idx];

		// Randomly switch case for letters to practice both Shift and non-Shift
		if (char !== " " && char.toUpperCase() !== char.toLowerCase()) {
			char = Math.random() < 0.5 ? char.toLowerCase() : char.toUpperCase();
		}

		drillText += char;
		if ((i + 1) % 8 === 0) drillText += " ";
	}

	chunks = [drillText.trim()];
	currentChunkIndex = 0;
	fullArticleText = drillText.trim();
	totalCharsTarget = drillText.trim().length;

	articleTitleBadge.textContent = "Drill: weakest keys";
	setStatus("Weak keys drill loaded. Type slowly.", "ok");

	if (!sessionActive) {
		startSession();
	} else {
		loadCurrentChunkIntoUI();
	}
}

function setFocusMode(mode) {
	if (mode === "typing") {
		focusTypingBtn.classList.add("bt-active");
		focusHeatmapBtn.classList.remove("bt-active");
		typingInput.scrollIntoView({ behavior: "smooth", block: "center" });
	} else {
		focusHeatmapBtn.classList.add("bt-active");
		focusTypingBtn.classList.remove("bt-active");
		keyboardHeatmap.scrollIntoView({ behavior: "smooth", block: "center" });
	}
}

chunkSizeRange.addEventListener("input", () => {
	chunkSizeLabel.textContent = `${chunkSizeRange.value} chars`;
});

toggleReferenceBtn.addEventListener("click", () => {
	const hidden = referenceTextEl.style.visibility === "hidden";
	referenceTextEl.style.visibility = hidden ? "visible" : "hidden";
	visibilityBadge.textContent = hidden ? "Visible" : "Hidden";
});

blindModeToggle.addEventListener("change", () => {
	if (blindModeToggle.checked) {
		referenceTextEl.style.visibility = "hidden";
		visibilityBadge.textContent = "Hidden (blind mode)";
	} else {
		referenceTextEl.style.visibility = "visible";
		visibilityBadge.textContent = "Visible";
	}
});

clearInputBtn.addEventListener("click", () => {
	typingInput.value = "";
	if (sessionActive && currentChunkIndex >= 0) {
		const chunk = chunks[currentChunkIndex] || "";
		renderReferenceHighlight(chunk, "");
	}
	updateStatsDisplays();
	updateProgress();
});

typingInput.addEventListener("input", handleTypingInput);
typingInput.addEventListener("keydown", flashKeyOnKeyboard);
restartChunkBtn.addEventListener("click", restartChunk);
nextChunkBtn.addEventListener("click", nextChunk);
focusTypingBtn.addEventListener("click", () => setFocusMode("typing"));
focusHeatmapBtn.addEventListener("click", () => setFocusMode("heatmap"));
practiceWorstKeysBtn.addEventListener("click", generateWorstKeysDrill);
startSessionBtn.addEventListener("click", startSession);

useSampleBtn.addEventListener("click", async () => {
	resetSession();
	setStatus("Loading demo article…", "muted");
	try {
		const title = "Touch typing";
		const text = await fetchWikipediaArticle(title);
		fullArticleText = text;
		articleTitle = title;
		prepareChunksFromArticle();
		setStatus("Demo article loaded.", "ok");
	} catch (err) {
		console.error(err);
		setStatus("Could not load demo.", "warn");
	}
});

loadArticleBtn.addEventListener("click", async () => {
	const raw = wikiInput.value;
	const title = parseWikipediaTitle(raw);
	if (!title) {
		setStatus("Provide a valid Wikipedia URL or title.", "warn");
		return;
	}
	resetSession();
	setStatus(`Loading article “${title}”…`, "muted");
	try {
		const text = await fetchWikipediaArticle(title);
		fullArticleText = text;
		articleTitle = title;
		prepareChunksFromArticle();
		setStatus(`Loaded “${articleTitle}”.`, "ok");
	} catch (err) {
		console.error(err);
		setStatus("Could not load article.", "warn");
	}
});

function prepareChunksFromArticle() {
	if (!fullArticleText) return;
	const cleaned = fullArticleText
		.replace(/\n{2,}/g, "\n\n")
		.replace(/\s+$/g, "")
		.trim();

	const approxLen = parseInt(chunkSizeRange.value, 10) || 260;
	chunks = splitIntoChunks(cleaned, approxLen);

	if (chunks.length === 0) {
		setStatus("Article seems empty.", "warn");
		return;
	}
	articleTitleBadge.textContent = articleTitle;
	chunkIndexBadge.textContent = `Chunk 0 / ${chunks.length}`;
	totalCharsTarget = cleaned.length;
	startSessionBtn.disabled = false;
}

// ------------------------
// Init
// ------------------------
buildKeyboard();
resetSession();
chunkSizeLabel.textContent = `${chunkSizeRange.value} chars`;
