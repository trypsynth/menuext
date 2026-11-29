const slotKeys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]
const labelAttributes = ["AXTitle", "AXDescription", "AXValue", "AXHelp"]
const systemIdentifierPrefix = "com.apple.menuextra."
const appNames = { TextInputMenuAgent: "Input menu" }
const osaScriptHelperBundleID = "net.tenshu.Hammerspoon-2.HammerspoonOSAScriptHelper"
const slowAnswerMilliseconds = 250
const warmUpDelaySeconds = 5
const unresponsivePIDs = new Set()
let warmUpTimer = null

module.exports = {
	start,
	stop,
	bindings: Object.fromEntries(slotKeys.map((key, index) => [`slot${index + 1}`, { pressed: () => speakMenuExtra(index + 1), message: `Menu extra ${index + 1}` }])),
	defaultHotkeys: Object.fromEntries(slotKeys.map((key, index) => [`slot${index + 1}`, [["alt", "shift"], key]]))
}

function speak(text) {
	if (hs.application.matchingName("VoiceOver")) {
		const escaped = text.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")
		hs.osascript.applescript(`tell application "VoiceOver" to output "${escaped}"`)
		return
	}
	hs.task.runAsync("/usr/bin/say", [text])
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
function systemItemLabel(extra) {
	const item = extra.children().find(child => child.attributeValue("AXIdentifier")?.startsWith(systemIdentifierPrefix))
	if (!item) return null
	const parts = labelParts(item)
	return parts.length ? parts.join(", ") : systemName(item.attributeValue("AXIdentifier"))
}

function label(application, extra) {
	const parts = labelParts(extra)
	if (parts.length) return parts.join(", ")
	return systemItemLabel(extra) ?? appNames[application.name] ?? application.name
}

// An app that doesn't answer costs a 1.5 second Accessibility timeout on every lookup, so skip any that were slow until they quit.
// Hammerspoon 2's AppleScript helper is one: it starts with the first spoken message and never answers.
function menuExtras() {
	const extras = []
	const applications = hs.application.runningApplications()
	const runningPIDs = new Set(applications.map(application => application.pid))
	for (const pid of unresponsivePIDs) {
		if (!runningPIDs.has(pid)) unresponsivePIDs.delete(pid)
	}
	for (const application of applications) {
		if (application.bundleID === osaScriptHelperBundleID || unresponsivePIDs.has(application.pid)) continue
		const started = Date.now()
		const menuBar = hs.ax.applicationElement(application)?.attributeValue("AXExtrasMenuBar")
		if (Date.now() - started >= slowAnswerMilliseconds) unresponsivePIDs.add(application.pid)
		if (!menuBar) continue
		for (const extra of menuBar.children()) {
			extras.push({ application, x: extra.position?.x ?? Infinity, label: label(application, extra) })
		}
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

function speakMenuExtra(slot) {
	const extras = menuExtras()
	const extra = extras[slot - 1]
	speak(extra ? extra.label : `No menu extra ${slot}. There are ${extras.length}.`)
}
