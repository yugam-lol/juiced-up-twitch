# Juiced Up Twitch (v0.4)

Themes and quality-of-life upgrades for Twitch's **own** chat. Chat's layout stays exactly Twitch's,
and it works alongside 7TV (it themes 7TV's chat too).

## Install / update
1. `chrome://extensions` → turn on **Developer mode**.
2. **Load unpacked** → pick this `better-twitch-chat` folder. Already installed? Click the ↻ reload icon on its card.
3. Refresh your Twitch tab.

## Settings
- Click the extension's toolbar icon, or
- click the **B** button next to the ⚙ under Twitch chat. It opens the same window as an overlay, like 7TV's.

## Themes
- **Clean Twitch:** Twitch (untouched), Darker, OLED, Soft, High Contrast, Light
- **Cinema:** Cinema, Cinema Glass (monochrome, editorial type: Manrope / Space Grotesk / DM Mono)
- **Stream colour:** Ambient (frosted chat over the blurred live stream), Tint (accent follows the stream)
- **Seasonal:** Christmas (lights + optional snowfall)

Each theme applies to **chat only** or **all of Twitch** (Home → Theme applies to).

## Features (v0.2.1)
- **Filters:** mute words and users, hide bots, hide !commands, hide sub/gift notices
- **Mentions inbox** (+ optional ping), **auto-claim channel points**, mod/VIP/streamer markers, **Alt+click a name for a private note**
- **Compact chat box:** gear + Chat button on the textbox's line, no empty strip
- **Settings window:** the toolbar icon opens it inside Twitch (drag the header, resize the corner); off Twitch it opens as a normal window
- Glass/Ambient themes use a tiny canvas instead of live blur, so they don't slow the stream

## Features (v0.2)
- Merge duplicate spam into one line with a ×count (hover the count to see who sent it)
- Active chatters pill: fades after 5s; hover the top of chat to show it again, or × to hide it
- Keyword and friend highlights
- Private notes on users: a ✎ appears next to their name in chat
- Hide clutter: Bits button, hype trains/polls/pinned banners, channel points
- Chat font and text size

## Files
- `src/shared/themes.js`: theme palettes
- `src/content/twitch.css`: how themes restyle Twitch's chat
- `src/content/main.js`: applies themes, decorations, the settings overlay
- `src/content/enhance.js`: spam merge, highlights, notes, active pill
- `src/shared/ambient.js`: samples the stream for the Stream colour themes
- `src/settings/`: the settings window
- `dev/test.html`: local test page that copies Twitch's chat structure (add `?7tv` for 7TV's); not needed by the extension
- `fonts/`: Manrope, Space Grotesk, DM Mono (SIL Open Font License, from Google Fonts)
