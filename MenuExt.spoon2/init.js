const slotKeys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]
const labelAttributes = ["AXTitle", "AXDescription", "AXValue", "AXHelp"]
const systemIdentifierPrefix = "com.apple.menuextra."
const appNames = { TextInputMenuAgent: "Input menu" }
const slowAnswerMilliseconds = 250
const warmUpDelaySeconds = 5
const doublePressMilliseconds = 500
const pageSize = slotKeys.length
const sidedModifier = /^(left|right)/
const actions = {
	...Object.fromEntries(slotKeys.map((key, index) => [`slot${index + 1}`, pressedAt => slotPressed(index + 1, pressedAt)])),
	nextPage,
	previousPage
}
const defaultKeys = { ...Object.fromEntries(slotKeys.map((key, index) => [`slot${index + 1}`, key])), nextPage: "=", previousPage: "`" }
const unresponsivePIDs = new Set()
const boundHotkeys = new Map()
let warmUpTimer = null
let page = 1
let lastSlot = null
let lastPressedAt = 0

const MenuExt = module.exports = {
	modifiers: ["alt", "shift"],
	get defaultHotkeys() {
		return Object.fromEntries(Object.entries(defaultKeys).map(([action, key]) => [action, [MenuExt.modifiers, key]]))
	},
	bindHotkeys,
	unbindHotkeys,
	menuExtras,
	start,
	stop
}

// hs.speech.announce() is silent for background apps like Hammerspoon, so VoiceOver users hear text through VoiceOver's AppleScript instead.
function speak(text) {
	if (hs.speech.isVoiceOverRunning) {
		const escaped = text.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")
		hs.osascript.applescript(`tell application "VoiceOver" to output "${escaped}"`)
		return
	}
	hs.speech.speak(text)
}

// Many extras give the same text as both title and description, so skip blanks and repeats.
function labelParts(element) {
	const parts = labelAttributes.map(attribute => element.attributeValue(attribute)).filter(value => typeof value === "string").map(value => value.replace(/\s+/g, " ").trim()).filter(Boolean)
	return [...new Set(parts)]
}

function systemName(identifier) {
	const words = identifier.slice(systemIdentifierPrefix.length).replace(/[-_.]/g, " ")
	return words.charAt(0).toUpperCase() + words.slice(1)
}

// On recent macOS, the system's own extras are unlabelled groups owned by MenuBarAgent, with the labelled com.apple.menuextra.<name> item inside.
function systemItem(extra) {
	return extra.children().find(child => child.attributeValue("AXIdentifier")?.startsWith(systemIdentifierPrefix))
}

function systemItemLabel(item) {
	const parts = labelParts(item)
	return parts.length ? parts.join(", ") : systemName(item.attributeValue("AXIdentifier"))
}

// What to call a menu extra, and the element to press to open it.
function describe(application, extra) {
	const parts = labelParts(extra)
	if (parts.length) return { label: parts.join(", "), target: extra }
	const item = systemItem(extra)
	if (item) return { label: systemItemLabel(item), target: item }
	return { label: appNames[application.name] ?? application.name, target: extra }
}

// An app that doesn't answer costs a 1.5 second Accessibility timeout on every lookup, so skip any that were slow until they quit.
function menuExtras() {
	const extras = []
	const applications = hs.application.runningApplications()
	const runningPIDs = new Set(applications.map(application => application.pid))
	for (const pid of unresponsivePIDs) {
		if (!runningPIDs.has(pid)) unresponsivePIDs.delete(pid)
	}
	for (const application of applications) {
		if (unresponsivePIDs.has(application.pid)) continue
		const started = Date.now()
		const menuBar = hs.ax.applicationElement(application)?.attributeValue("AXExtrasMenuBar")
		if (Date.now() - started >= slowAnswerMilliseconds) unresponsivePIDs.add(application.pid)
		if (!menuBar) continue
		menuBar.children().forEach((extra, index) => {
			extras.push({ application, index, x: extra.position?.x ?? Infinity, ...describe(application, extra) })
		})
	}
	return extras.sort((first, second) => first.x - second.x)
}

// The first lookup is slow, since macOS takes a moment to start talking to each app, so do it shortly after starting instead of on the first key press.
function start() {
	if (warmUpTimer) return
	warmUpTimer = hs.timer.doAfter(warmUpDelaySeconds, menuExtras)
}

function stop() {
	if (warmUpTimer) {
		warmUpTimer.stop()
		warmUpTimer = null
	}
}

// Hammerspoon can't wait on itself to press one of its own menu extras, so System Events clicks those from another process.
function open({ application, index, label, target }) {
	if (application.pid === hs.appinfo.pid) {
		hs.osascript.applescript(`tell application "System Events" to click menu bar item ${index + 1} of menu bar 2 of (first process whose unix id is ${application.pid})`).then(({ success }) => {
			if (!success) speak(`Couldn't open ${label}.`)
		})
		return
	}
	try {
		target.performAction("AXPress")
	} catch (e) {
		// Some apps don't answer until their menu closes again, which looks like a timeout even though it opened.
		if (e.code === "kAXErrorCannotComplete") return
		console.error(`[MenuExt] Couldn't open ${label}: ${e.message}`)
		speak(`Couldn't open ${label}.`)
	}
}

// Once speaks the menu extra, twice in quick succession opens it.
function slotPressed(slotOnPage, pressedAt) {
	const slot = (page - 1) * pageSize + slotOnPage
	const isDoublePress = slot === lastSlot && pressedAt - lastPressedAt < doublePressMilliseconds
	lastSlot = isDoublePress ? null : slot
	lastPressedAt = pressedAt
	const extras = menuExtras()
	const extra = extras[slot - 1]
	if (!extra) speak(`No menu extra ${slot}. There are ${extras.length}.`)
	else if (isDoublePress) open(extra)
	else speak(extra.label)
}

function speakPage(count) {
	const first = (page - 1) * pageSize + 1
	speak(`Page ${page}, menu extras ${first} to ${Math.min(count, page * pageSize)}.`)
}

function nextPage() {
	const count = menuExtras().length
	const pages = Math.max(1, Math.ceil(count / pageSize))
	if (page >= pages) {
		speak(`No more menu extras. Page ${page} of ${pages}.`)
		return
	}
	page++
	speakPage(count)
}

function previousPage() {
	if (page <= 1) {
		speak("Already on page 1.")
		return
	}
	page--
	speakPage(menuExtras().length)
}

// Looking up menu extras takes a moment, so it runs just after the key press instead of holding up the keyboard.
function runSoon(action) {
	const pressedAt = Date.now()
	hs.timer.doAfter(0, () => action(pressedAt))
}

// hs.hotkey can't tell left modifiers from right ones and hs.eventtap can, but it has to look at every key press, so it's only used when a side is asked for.
function bind(mods, key, action) {
	if (!mods.some(mod => sidedModifier.test(mod))) return hs.hotkey.bind(mods, key, () => runSoon(action), null, null)
	// Event tap hotkeys also call this for key repeats, which mustn't count as a double press.
	let isHeld = false
	return hs.eventtap.bindHotkey(mods, key, () => {
		if (isHeld) return
		isHeld = true
		runSoon(action)
	}, () => {
		isHeld = false
	})
}

function bindHotkeys(mapping) {
	for (const action of Object.keys(mapping)) {
		if (!actions[action]) throw new Error(`MenuExt has no action called '${action}'. It has: ${Object.keys(actions).join(", ")}`)
	}
	for (const [action, hotkey] of Object.entries(mapping)) {
		unbindHotkeys([action])
		if (!hotkey) continue
		const [mods, key] = Array.isArray(hotkey) ? hotkey : [hotkey.mods, hotkey.key]
		const bound = bind(mods, key, actions[action])
		if (!bound) throw new Error(`MenuExt couldn't bind ${[...mods, key].join("+")} to ${action}`)
		boundHotkeys.set(action, bound)
	}
	return MenuExt
}

function unbindHotkeys(names = Object.keys(actions)) {
	for (const name of names) {
		boundHotkeys.get(name)?.disable()
		boundHotkeys.delete(name)
	}
	return MenuExt
}
