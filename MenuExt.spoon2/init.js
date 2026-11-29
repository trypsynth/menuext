const slotKeys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]
const labelAttributes = ["AXTitle", "AXDescription", "AXValue", "AXHelp"]
const systemIdentifierPrefix = "com.apple.menuextra."
const appNames = { TextInputMenuAgent: "Input menu" }

module.exports = {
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

// TODO: This is slow on first run, figure out why
function menuExtras() {
	const extras = []
	for (const application of hs.application.runningApplications()) {
		const menuBar = hs.ax.applicationElement(application)?.attributeValue("AXExtrasMenuBar")
		if (!menuBar) continue
		for (const extra of menuBar.children()) {
			extras.push({ application, x: extra.position?.x ?? Infinity, label: label(application, extra) })
		}
	}
	return extras.sort((first, second) => first.x - second.x)
}

function speakMenuExtra(slot) {
	const extras = menuExtras()
	const extra = extras[slot - 1]
	speak(extra ? extra.label : `No menu extra ${slot}. There are ${extras.length}.`)
}
