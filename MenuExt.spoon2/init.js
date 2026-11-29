const slotKeys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]
const labelAttributes = ["AXHelp", "AXValue", "AXTitle", "AXDescription"]

module.exports = {
	bindings: Object.fromEntries(slotKeys.map(key => [`slot${key}`, { pressed: () => speakMenuExtra(Number(key)), message: `Menu extra ${key}` }])),
	defaultHotkeys: Object.fromEntries(slotKeys.map(key => [`slot${key}`, [["alt", "shift"], key]]))
}

function speak(text) {
	if (hs.application.matchingName("VoiceOver")) {
		const escaped = text.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")
		hs.osascript.applescript(`tell application "VoiceOver" to output "${escaped}"`)
		return
	}
	hs.task.runAsync("/usr/bin/say", [text])
}

function label(application, extra) {
	const values = labelAttributes.map(attribute => extra.attributeValue(attribute)).filter(Boolean)
	return values.length ? values.join(" - ") : application.name
}

// TODO: This is slow on first run, figure out why
function menuExtras() {
	const extras = []
	for (const application of hs.application.runningApplications()) {
		const menuBar = hs.ax.applicationElement(application)?.attributeValue("AXExtrasMenuBar")
		if (!menuBar) continue
		for (const extra of menuBar.children()) {
			const position = extra.position
			extras.push({ application, extra, hidden: !position, x: position?.x, label: label(application, extra) })
		}
	}
	return extras.sort((first, second) => first.hidden || second.hidden ? 0 : first.x - second.x)
}

function speakMenuExtra(slot) {
	speak(menuExtras()[slot - 1].label)
}
