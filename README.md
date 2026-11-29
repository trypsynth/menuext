# MenuExt

MenuExt is a [Hammerspoon 2](https://www.hammerspoon.org/2/) spoon that allows you to get spoken info about all your menu extras with simple global hotkeys.

## Installation

First, download and install Hammerspoon 2. You can do so either [from their Github](https://github.com/Hammerspoon/Hammerspoon2/releases/latest), or through homebrew simply by running:

```bash
$ brew install --cask hammerspoon/tap/hammerspoon2
```

in Terminal. Once you have it installed, run it, and follow the prompts to grant accessibility permissions (I also choose to show it in the menu bar only in its settings, so it stays out of your command-tab switcher)

If you're a VoiceOver user, you also need to allow external apps to control VoiceOver through Apple Script. To do so, open VoiceOver utility with VO + f8, navigate to the "General" section and check the "Allow VoiceOver to be controlled with AppleScript" checkbox.

Once Hammerspoon 2 is installed and configured, add the following line to your `init.js`:

```js
hs.spoons.use("MenuExt", { source: "trypsynth/menuext", hotkeys: "default" })
```

Reload your configuration for your new changes to take effect. Mac OS will warn you that Hammerspoon 2 is trying to control Voice Over. Grant it permission and the spoon should start working. If VoiceOver isn't running, MenuExt speaks with the system voice instead.

## Keys.

Use option+shift+1-0 to get information about the menu extra in that slot, counted from left to right. macOS's own menu extras (Wi-Fi, Battery, Clock, Control Center and so on) are named, with their current value where macOS gives one, such as "Battery, 76%".

## Credits

* Instillation instructions adapted from [Indent Beeper](https://github.com/pitermach/IndentBeeper).
* Initial code for getting the text of each menu extra by [Mikolaj Holysz](https://www.github.com/mikolysz).
