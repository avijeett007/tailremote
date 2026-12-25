# System Shortcuts for the Browser Viewer

> A fork feature for [TailRemote](https://github.com/LewisOrton/tailremote): switch apps, open Mission Control, change Spaces and launch Spotlight on a remote Mac (or Windows PC) from any browser, with no extra permissions and no native changes.

**Branch:** [`feat/system-shortcuts-menu`](https://github.com/avijeett007/tailremote/tree/feat/system-shortcuts-menu) (also merged into this fork's `main`)
**Upstream discussion:** [LewisOrton/tailremote#66](https://github.com/LewisOrton/tailremote/issues/66)
**Scope:** `web/` and `tests/` only. The native hosts are unchanged.

---

## Contents

1. [The setup](#1-the-setup)
2. [The problem](#2-the-problem)
3. [What we built](#3-what-we-built)
4. [How it works](#4-how-it-works)
5. [Using it](#5-using-it)
6. [Design decisions](#6-design-decisions)
7. [Testing](#7-testing)
8. [Building on Intel and Apple Silicon](#8-building-on-intel-and-apple-silicon)
9. [Why TailRemote works well across Macs](#9-why-tailremote-works-well-across-macs)
10. [Video outline](#10-video-outline)

---

## 1. The setup

The goal was to use one Mac from another for work over a private [Tailscale](https://tailscale.com) network:

| Role | Machine | How it runs TailRemote |
|---|---|---|
| Host (being controlled) | Intel MacBook Pro (x86_64, macOS 15) | Built from source. The official release only targets Apple Silicon. |
| Host (being controlled) | Apple Silicon Mac | Built from this fork's `main` |
| Viewer | Any Mac, iPad or phone on the tailnet | Just a browser at `https://<machine>.ts.net:7443` |

Before installing, the upstream code was reviewed for safety. That covered network endpoints (only an update check), how the updater verifies downloads (SHA-256, code signature and Team ID), the root helper used for unlocking the lock screen (it only accepts connections from processes that pass a code-signing check), and the shell commands it runs (only standard system tools). The release DMG's checksum was also checked against the published `SHA256SUMS.txt`.

## 2. The problem

The viewer is a web page. When you control a Mac **from another Mac**, the *local* macOS sees your keyboard and trackpad first and keeps anything it considers a system shortcut:

| You press on the local Mac | What you wanted (remote Mac) | What actually happens |
|---|---|---|
| ⌘Tab | Switch remote app | Switches **local** app |
| ⌃↑ / three-finger swipe up | Remote Mission Control | **Local** Mission Control |
| ⌃← / ⌃→ / three-finger swipe sideways | Change remote Space | Changes **local** Space |
| ⌘Space | Remote Spotlight | **Local** Spotlight or Raycast |

The browser is never told these keys were pressed, so no amount of JavaScript can forward them. The browser's Keyboard Lock API doesn't solve it either: Safari doesn't support it, and even in Chromium it only applies in fullscreen and still can't reliably capture macOS system shortcuts (see upstream #210). Upstream tracks native capture of these shortcuts in #66 and #15. That approach needs a native event tap and Accessibility permission on the viewer.

We wanted something that works **today, in any browser, with nothing to install on the viewer**.

## 3. What we built

Four layers, each useful on its own:

### 3.1 System shortcuts panel
A **System shortcuts** section in the viewer's **Stream** panel. One click sends the host's default chord:

| macOS host | Sends | Windows host | Sends |
|---|---|---|---|
| Mission Control | ⌃↑ | Task View | Win+Tab |
| App Windows | ⌃↓ | Switch App | Alt+Tab |
| Switch App | ⌘Tab | Show Desktop | Win+D |
| Show Desktop | F11 | ◀ / ▶ Desktop | Ctrl+Win+← / → |
| ◀ / ▶ Space | ⌃← / ⌃→ | Start | Win |
| Spotlight | ⌘Space | | |

### 3.2 Viewer hotkeys
Every action also has a keyboard shortcut, by default **⌃⌥⇧ (Control+Option+Shift) + key**:

| ⌃⌥⇧ + | macOS host | Windows host |
|---|---|---|
| ↑ | Mission Control | Task View |
| ↓ | App Windows | n/a |
| ← / → | Previous / next Space | Previous / next desktop |
| Tab | Switch App | Alt+Tab |
| D | Show Desktop | Show Desktop |
| Space | Spotlight | Start |
| H | Show/hide floating bar | Show/hide floating bar |

### 3.3 Floating shortcut bar
An optional translucent strip of the same buttons over the remote screen:
- Sits at 55% opacity and turns solid on hover.
- Drag it by the ⋮⋮ grip; double-click the grip to reset its position; × hides it.
- Never takes keyboard focus, so typing keeps going to the remote machine.
- Remembers whether it's shown and where it was.

### 3.4 Custom key bindings
**Stream → System shortcuts → Customize keys.** Click a key, press the new combination, and Esc cancels.
- Validation rejects:
  - combinations with no modifier, or Shift alone (it would type text)
  - modifier keys with no regular key
  - a combination another action already uses ("Already used by Mission Control")
- There's a reset button per key, plus **Reset all keys**.
- Bindings are saved per browser and per host type (Mac or Windows).

## 4. How it works

### 4.1 The key insight: macOS matches shortcuts on the exact modifier set

macOS (and Windows) only fire a system shortcut if the modifiers match **exactly**. ⌃↑ is Mission Control, but ⌃⌥⇧↑ is nothing to the OS, so it passes through to the browser. The viewer catches that chord, translates it, and sends the real shortcut to the remote machine.

### 4.2 End-to-end flow

```mermaid
sequenceDiagram
    autonumber
    participant U as You (local Mac)
    participant OS as Local macOS
    participant V as Browser viewer (input.js)
    participant H as TailRemote host (remote Mac)
    participant R as Remote macOS

    U->>OS: Press ⌃⌥⇧ + ↑
    OS-->>V: Not a system shortcut, so deliver keydown
    Note over V: ⌃, ⌥, ⇧ were already forwarded as they were pressed
    V->>V: matchViewerHotkey() → Mission Control
    V->>H: key up ⌃ ⌥ ⇧ (release held trigger modifiers)
    V->>H: key down ⌃ · key down ↑ · key up ↑ · key up ⌃
    H->>R: CGEvent posted at .cghidEventTap
    R-->>U: Mission Control opens on the remote screen
```

Frames captured from the real input pipeline during testing:

```
hold ⌃⌥⇧        → down Ctrl(m2)  down Alt(m6)  down Shift(m7)
press ↑ (caught) → up Ctrl  up Alt  up Shift(m0)      ← host is clean
                 → down Ctrl(m2)  down ArrowUp(m2)  up ArrowUp(m2)  up Ctrl(m0)
release ⌃⌥⇧     → (nothing sent: already released)
```

### 4.3 Architecture

```mermaid
flowchart LR
    subgraph Viewer["Browser viewer (web/)"]
        SS["system-shortcuts.js<br/>tables · bindings · validation · matcher"]
        IN["input.js<br/>hardwareKey() → keyChord()"]
        PS["panel-stream.js<br/>System shortcuts section"]
        HE["hotkey-editor.js<br/>Customize keys"]
        HUD["shortcut-hud.js<br/>floating bar"]
        LS[("localStorage<br/>bindings · bar state")]
    end
    Host["TailRemote host<br/>(unchanged)"]

    PS --> IN
    HUD --> IN
    HE --> SS
    IN --> SS
    SS <--> LS
    HUD <--> LS
    IN -- "WebRTC data channel<br/>(existing key frames)" --> Host
```

| File | Role |
|---|---|
| `web/system-shortcuts.js` (new) | Pure module: per-platform shortcut tables, default and custom bindings, validation, `matchViewerHotkey()`, labels for Mac and non-Mac viewers |
| `web/input.js` | `keyChord(mods, key)`: releases everything held, presses modifiers in order, taps the key, releases in reverse. Hotkey interception in `hardwareKey()`, next to the existing Ctrl+Alt+Del handling |
| `web/panel-stream.js` | Renders the System shortcuts section, the floating-bar toggle and the editor |
| `web/hotkey-editor.js` (new) | Records new key combinations in the capture phase so nothing leaks to the remote machine |
| `web/shortcut-hud.js` (new) | Floating bar: drag, persistence, focus-safe buttons |
| `web/app.js`, `web/panels.js` | Wiring; the bar refreshes when the host changes |
| `web/i18n.js`, `web/style.css` | English strings (other languages fall back to English) and styles |
| `tests/system-shortcuts.test.mjs` (new) | 11 unit tests |

### 4.4 Why no host changes were needed

The existing pipeline already did the hard part:
- `emitKey()` adds every currently held modifier to each key frame.
- The macOS host builds each `CGEvent`'s flags from that value and posts it at `.cghidEventTap`. That's the level where WindowServer and the Dock evaluate system shortcuts, so a synthetic ⌃↑ behaves like a physical one.
- Every key code we send (`ArrowUp`, `Tab`, `Space`, `F11`, `KeyD`, `MetaLeft`…) already exists in both host key tables. A unit test checks this against `PlatformInput.swift` and `windows/host/rtc/Input.cpp`.

## 5. Using it

1. Open the viewer (`https://<machine>.ts.net:7443`) and connect.
2. Choose one of these:
   - **Click:** open **Stream** in the top toolbar and use **System shortcuts**.
   - **Keyboard:** hold **⌃⌥⇧** and press ↑ / ← / → / Tab / Space / D.
   - **Floating bar:** press **⌃⌥⇧H**, or turn it on with **Stream → Floating bar**.
3. To change a shortcut: **Stream → System shortcuts → Customize keys**, click a key, then press the new combination.

**Tip:** pick custom combinations your local Mac doesn't already use. Anything the local OS keeps (⌘Tab, ⌘Space, ⌃↑…) never reaches the viewer.

**Extra for remote Macs:** set **hot corners** on the host Mac (System Settings → Desktop & Dock → Hot Corners). Moving the remote cursor into a corner then opens Mission Control or shows the desktop without any keys at all.

## 6. Design decisions

| Decision | Why |
|---|---|
| **Web-only** | Works in Safari, Chrome, Firefox, iPad and phone; nothing to install on the viewer; no Accessibility permission; the host binary stays untouched and small (TailRemote's core promise). |
| **⌃⌥⇧ as the default** | The OS doesn't reserve it, it's rarely used by apps, it's easy to hold with one hand, and it's the same on Mac and Windows viewers. |
| **Release trigger modifiers before sending** | Without this the host would see ⌃⌥⇧⌃↑, and macOS's exact-match rule would ignore it. It also stops stuck modifiers. |
| **Send literal codes, bypass the Ctrl/Cmd swap** | The swap setting is for typing. System shortcuts must hit the host's real bindings. |
| **Host defaults, not detected bindings** | The host doesn't report its shortcut settings. Defaults cover the vast majority of setups, and the viewer can still rebind the trigger. |
| **No Linux host defaults** | GNOME, KDE, Hyprland and Sway disagree on bindings, so we'd rather show nothing than send the wrong thing. |
| **Overrides per browser and per host type** | A Mac viewer controlling a Windows PC needs different triggers from one controlling a Mac. |
| **Pure `system-shortcuts.js`** | All logic (tables, validation, matching, storage) is unit-testable in Node without a DOM. |
| **Defensive storage** | Corrupt, out-of-range or hostile `localStorage` values are dropped instead of crashing input handling. |
| **Floating bar off by default** | Nothing changes for people who don't want it. |

## 7. Testing

### Automated: `node --test tests/*.test.mjs` passes 48/48 (11 new)

The new tests cover:
- Default bindings for each host type; Linux and unknown hosts get none.
- Every action has a unique id, an English label and valid modifiers.
- Every key code sent exists in the macOS and Windows host key tables.
- Exact-modifier matching: adding ⌘ or using plain ⌃ doesn't trigger; CapsLock is ignored.
- Hotkeys are unique per platform, and H is reserved for the floating bar.
- Custom bindings: rebinding, matching, saving, re-reading, resetting.
- Rejection of conflicts, Shift-only, no-modifier and modifier-only combinations; the floating-bar key is protected.
- Corrupt or hostile storage is ignored.
- Labels for Mac (`⌃⌘M`) and non-Mac (`Ctrl+Win+M`) viewers.

### Browser-level (Playwright, against the real files served by the host)
- The panel renders the right buttons for macOS, Windows and Linux hosts.
- Each button sends the correct key chord.
- The real `installInput()` key path produces the frame sequence shown in §4.2, with no stuck keys.
- A plain ⌃↑ passes through unchanged.
- A custom binding (⌃⌘M) fires Mission Control, and the old default goes back to being a normal key.
- The editor shows the combination live while you press it, catches conflicts, and cancels on Esc.
- Clicking floating-bar buttons leaves keyboard focus on the remote screen.

### End-to-end over Tailscale
- Intel MacBook Pro host (self-built, macOS 15.8) ← controlled from a Mac browser: ✅
- Apple Silicon Mac host (self-built from this fork) ← controlled from a Mac browser: ✅

### Not covered
- A Windows host end-to-end. The bindings are the standard defaults and the key codes are checked against the Windows key table.
- The esbuild bundling step used by official releases. The other minifier path ran fine in local release builds.

## 8. Building on Intel and Apple Silicon

The feature is architecture-independent: it's JavaScript and CSS that run in the viewer's browser. The build copies `web/` into the app the same way for both architectures.

```bash
git clone https://github.com/avijeett007/tailremote
brew install mbedtls@3            # Homebrew TLS library used by TailRemote's WebRTC engine
cd tailremote/macos && ./install.sh   # builds for the current architecture → ~/Applications/TailRemote.app
```

- **Apple Silicon:** Homebrew is at `/opt/homebrew`, which `Package.swift` checks first.
- **Intel:** Homebrew is at `/usr/local`, which is also on the list. Official releases are arm64-only, so building from source is the only way to run a host on Intel.
- **Signing and updates:** self-built apps are signed with your own certificate (or ad-hoc). The built-in updater refuses official updates because the Team ID differs. To update, `git pull` and run `./install.sh` again.
- **Permissions:** macOS asks for **Screen Recording** and **Accessibility** on first launch.
- **Check it's working:** `~/.local/bin/tailremote status` should report `Status: Ready`.

## 9. Why TailRemote works well across Macs

- **Tiny native host.** The official signed macOS DMG is about 0.57 MB. It's pure AppKit plus TailRemote's own C WebRTC engine (TailRTC), with no Electron and no bundled browser engine.
- **No viewer app.** Any browser on the tailnet is a viewer: another Mac, an iPad, a phone.
- **Peer-to-peer over your own network.** Video, audio and input go directly between your devices over Tailscale's encrypted WireGuard tunnel, with no TailRemote account or cloud relay.
- **Hardware video.** The host encodes with VideoToolbox (HEVC/H.264), and the browser decodes in hardware. Even the Intel MacBook Pro reported hardware H.265 and H.264 encoders.
- **Works on every Mac you own.** Official builds for Apple Silicon, and (as shown here) it builds from source for Intel, so old and new Macs work together.
- **Easy for agents and scripts.** A command-line tool (`tailremote status | start | stop | url …`) and a `SKILL.md` make it easy to automate.
- **Open source (AGPL-3.0).** You can audit it, fork it, and extend it, like this feature.

> **Security note:** in Tailscale mode, anyone who can reach the host on your tailnet can control it. Tailscale access rules (ACLs) are the access control. If your tailnet includes servers or shared devices, limit `tcp:7443` (web UI) and UDP (video stream) on your Macs to your personal devices.

## 10. Video outline

A suggested 60–90 second structure:

| # | Beat | On screen | Voiceover idea |
|---|---|---|---|
| 1 | Hook | Two Macs side by side; ⌘Tab switches the *wrong* Mac | "Remote-controlling a Mac from a Mac has one annoying problem…" |
| 2 | Problem | Three-finger swipe and ⌃↑ open Mission Control locally | "Your own Mac grabs every system shortcut before the remote Mac sees it." |
| 3 | TailRemote intro | Browser opens `https://<machine>.ts.net:7443`, stream appears | "TailRemote: a half-megabyte host, peer-to-peer over Tailscale, any browser as the viewer." |
| 4 | Feature 1 | Stream → System shortcuts → Mission Control | "One click: Mission Control, Spaces, Spotlight, on the remote Mac." |
| 5 | Feature 2 | Hold ⌃⌥⇧, tap ↑ / ← / → | "Or keep your hands on the keyboard: Control-Option-Shift plus an arrow." |
| 6 | Feature 3 | ⌃⌥⇧H, drag the translucent bar, click Switch App | "A floating bar you can park anywhere. It never steals your typing." |
| 7 | Feature 4 | Customize keys: rebind Mission Control to ⌃⌘M | "Don't like the defaults? Rebind anything in two clicks." |
| 8 | How | §4.2 sequence diagram | "The trick: macOS only matches exact modifier sets, so ⌃⌥⇧ slips through, and the viewer swaps in the real shortcut." |
| 9 | Proof | Terminal: `node --test` showing 48/48; Intel and Apple Silicon hosts | "Web-only, no permissions, tested on Intel and Apple Silicon." |
| 10 | Close | Fork URL, issue #66 | "It's open source. Grab the fork and try it." |

**Recording tips:**
- Turn on the floating bar *before* recording so it shows in the first stream shot.
- Have a couple of Spaces with different wallpapers on the host so Space switching is obvious.
- Use hot corners for a quick "no keyboard at all" moment.
- Hide your tailnet hostname in the address bar if you're sharing the video publicly.
