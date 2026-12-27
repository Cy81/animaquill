<div align="center">

<img src="packages/web/public/icon.svg" width="72" alt="">

# AnimaQuill

**Let AI make the video. Change anything, any time.**

Say what you want, and AI builds the animation on a timeline. If something is off, nudge it yourself, or select it and say what to change. The picture updates on the spot.

Free and open source. Runs in the browser, no account. Bring your own AI: an API key, or a Claude or ChatGPT subscription.

### [Open the editor →](https://app.animaquill.com)

[Website](https://animaquill.com/en/) · [Getting started](docs/getting-started.md) (Chinese) · [Changelog](CHANGELOG.md) (Chinese) · [中文](README.md)

[![npm](https://img.shields.io/npm/v/animaquill)](https://www.npmjs.com/package/animaquill) [![CI](https://github.com/animaquill/animaquill/actions/workflows/ci.yml/badge.svg)](https://github.com/animaquill/animaquill/actions/workflows/ci.yml) [![AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)

<img src="docs/images/hero.webp" width="100%" alt="One message in the chat: AI rewrites the title, makes the character smile and recolours the captions, marking in green what it changed">

<sub>One message, 14 changes. The real editor and a real AI, with the waiting cut short. The message says: “Change the title to ‘No more hiding today’, with ‘no more hiding’ bigger and bright yellow. Make him smile in this shot. Turn the word being sung teal in the Chinese captions.”</sub>

</div>

> The interface and most of the documentation are in Chinese for now. The AI assistant answers in whatever language you write.

## Every film here opens as a project you can edit

Not a single shot was filmed, and there is no video footage in the projects: code draws every frame. Click a film in Chrome or Edge on a computer and its project opens in the browser, with the clips, the words and the code behind the pictures. Change anything you like; you are editing your own copy. No AI needed.

<p align="center">
<a href="https://app.animaquill.com/?example=squeeze-earth"><img src="docs/images/films/squeeze-earth.webp" width="75%" alt="Squeeze the Earth: a caliper squeezes the Earth to a marble, and in the end to a black hole"></a>
<a href="https://app.animaquill.com/?example=two-dots"><img src="docs/images/films/two-dots.webp" width="23.7%" alt="Just two dots to go: the dragon AI drew comes alive once you dot its eyes"></a>
<a href="https://app.animaquill.com/?example=first-version"><img src="docs/images/films/first-version.webp" width="19.4%" alt="Let's go with the first version: a client keeps asking, the picture keeps changing"></a>
<a href="https://app.animaquill.com/?example=flawless"><img src="docs/images/films/flawless.webp" width="19.4%" alt="Flaws: 0, a hand-drawn short"></a>
<a href="https://app.animaquill.com/?example=unsent"><img src="docs/images/films/unsent.webp" width="19.4%" alt="All she wrote back was “mm”, a hand-drawn short"></a>
<a href="https://app.animaquill.com/?example=no-messages"><img src="docs/images/films/no-messages.webp" width="19.4%" alt="0 new messages, a hand-drawn short"></a>
<a href="https://app.animaquill.com/?example=no-avatar"><img src="docs/images/films/no-avatar.webp" width="19.4%" alt="The account with no avatar, a hand-drawn short"></a>
</p>

| Film | Try this once it is open |
| --- | --- |
| **[捏地球](https://app.animaquill.com/?example=squeeze-earth)** (Squeeze the Earth)<br>Science, landscape, 59 seconds | In `code/world.js`, change the Earth’s `mass` from 1 to 1.2 and save. The size of the black hole, the escape speed, the length of a month: pictures, big titles and readouts are recalculated throughout the film |
| **[就差两点](https://app.animaquill.com/?example=two-dots)** (Just two dots to go)<br>Promo, vertical, 2 min 16 s | Drag the dragon. The dragon, the snowy mountains, the city and the concert are all drawn by code |
| **[还是用第一版吧](https://app.animaquill.com/?example=first-version)** (Let's go with the first version)<br>Promo, vertical, 33 seconds | Rewrite what the client says in `code/story.js`, and the chat and the revision history follow. There are 264 clips in 33 seconds, and you can edit every one |
| **[瑕疵：0](https://app.animaquill.com/?example=flawless)** (Flaws: 0), **[她只回了一个「嗯」](https://app.animaquill.com/?example=unsent)** (All she wrote back was “mm”), **[0 条新消息](https://app.animaquill.com/?example=no-messages)** (0 new messages), **[那个没头像的号](https://app.animaquill.com/?example=no-avatar)** (The account with no avatar)<br>Shorts in a hand-drawn style, vertical, 47 to 58 seconds | Drag the characters, change their faces, rewrite the chat on the phone. In the captions, each word changes colour and pops as it is sung |

## Change one thing, and only that changes

Most AI video tools hand you a finished clip, and one small flaw means generating it all again. Here AI builds clips on a timeline that you can edit, just like the ones you make yourself.

<table>
  <tr>
    <td width="50%"><img src="docs/images/drag.webp" alt="Dragging the cap off his head, right in the picture"></td>
    <td width="50%"><img src="docs/images/ai-chat.webp" alt="What AI changed in this turn, before and after, each with its own undo"></td>
  </tr>
  <tr>
    <td valign="top"><b>Grab it and drag.</b> AI can build a scene with its characters and props as separate parts. In this one, even the cap comes off his head.</td>
    <td valign="top"><b>Every change is listed.</b> Undo only the ones you don’t want, or the whole turn at once. Your own changes stay.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/scene-code.webp" alt="Change one colour in the code and the blue hoodie in the picture turns red"></td>
    <td width="50%"><img src="docs/images/tracks.webp" alt="The timeline: Chinese and English captions, titles and pictures on their own tracks"></td>
  </tr>
  <tr>
    <td valign="top"><b>Go as deep as you like.</b> The pictures are web code written by AI. If you don’t code, drag things or ask AI. If you do, change a line, save, and the preview follows.</td>
    <td valign="top"><b>The timeline is a real one.</b> Pictures, titles, captions, music and sound effects each sit on their own tracks, and behave as they do in the editors you know.</td>
  </tr>
</table>

- **Select, then say it.** Pick a clip, a character or a caption, press `Ctrl+I`, and say “bigger” or “make it night”.
- **A plan first.** When you start a new film from one sentence, AI lays out a plan first. You edit it and give the go-ahead before it starts.
- **It checks its own work.** With a model that takes images, AI sees the picture. It also measures the sound for loudness, clipping and silence. Then it reviews its own work for missing media, text that is too small, or things running out of frame.
- **Work at the same time.** You don’t have to stop while it works. If you both change the same thing, yours wins.

## What you expect from a pro editor

| | |
| --- | --- |
| **Your own media** | Drag in video, images, audio and fonts |
| **Editing** | Multiple tracks, snapping, ripple, roll, slip and slide edits, speed changes that keep the pitch, reverse, freeze frames |
| **Animation** | Keyframes on position, size, rotation, colour and effects, Bézier curves, springs, easing presets, motion paths |
| **Transitions and effects** | 16 transitions; 23 picture effects: colour, LUTs, green screen, glow, shadow, mosaic and more |
| **Titles and captions** | Type right in the picture, styled titles, word-by-word animation and highlighting, bilingual captions; import SRT and VTT, or paste a script and have it split into captions (no speech recognition yet) |
| **Sound** | A mixer with EQ, compressor, limiter and reverb; record against the picture with a prompter; music and sound effects made by code |
| **Scenes** | 3D (three.js), charts and map projections (D3), formulas (KaTeX) and Lottie built in; 12 scene templates in 6 themes |
| **Export** | MP4 on your own computer, up to 4K at 60 fps, no watermark; one-click sizes for YouTube, Bilibili, Douyin and Xiaohongshu (RedNote); captions burned in or as SRT |

## Try it in 30 seconds

Open **[app.animaquill.com](https://app.animaquill.com)** in Chrome or Edge (157 or later) on a computer. Open one of the films above and change something. To have AI make a video, connect your own AI first (next section), then say what you want.

To run it on your own computer, with [Node.js](https://nodejs.org) 22 or later:

```bash
npx animaquill
```

New here? [Getting started](docs/getting-started.md) (Chinese) takes you from one sentence to your first exported MP4 in about ten minutes.

## Bring your own AI

**With an API key:** enter it in the editor. More than twenty services work, including OpenAI, Claude, Gemini, DeepSeek, Qwen, Kimi and Doubao, as well as Ollama and LM Studio on your own computer. The software is free; you pay the AI service you chose for what you use. Zhipu, MiniMax, Z.ai and NVIDIA do not allow web pages to connect directly, so use `npx animaquill` for those.

**With a Claude or ChatGPT subscription:** let Claude Code or Codex on your computer edit the project you have open. Each change it makes shows in the editor right away. This needs Node.js 22 or later.

```bash
# Claude Code: the tools, and a skill on how to use them
claude plugin marketplace add animaquill/animaquill
claude plugin install animaquill@animaquill

# Codex
codex mcp add animaquill -- npx -y animaquill@latest mcp
```

Then open a project in the editor and choose “帮助 › 连接电脑上的 AI 工具” (Help › Connect AI tools on this computer) in the menu. Claude Desktop, Cursor and VS Code work too: the same window says how, and the [local version’s README](packages/local/README.md#让-claude-code--codex-改项目) (Chinese) has more detail.

## Everything stays with you

No account, no backend, and your media is not uploaded. Choose “存到文件夹” (Save to folder) and the project is a folder on your computer: plain text plus media, fine in Git, in a [documented format](docs/project-format.md). Until then it lives only in this browser, and clearing the browser’s data deletes it. Only when you use AI do the conversation and what it needs to see go to the AI service you chose.

## Browsers

| Browser | What works |
| --- | --- |
| Chrome and Edge on a computer, 157 or later | Everything |
| Earlier Chrome and Edge | Editing, but HTML scenes only show a placeholder, and frames with scenes cannot be exported |
| Firefox | Editing, with the same limits for HTML scenes; projects stay in the browser, and AI tools on your computer cannot connect |
| Phones and tablets | Not supported |

## Documentation

- [Getting started](docs/getting-started.md) (Chinese): from one sentence to your first exported video
- [Local version, command line and MCP](packages/local/README.md) (Chinese)
- [Project format](docs/project-format.md) (Chinese), [what scenes can use](docs/scene-runtime.en.md), [model packs](docs/model-packs.md) (Chinese)

## Develop, or host your own

Needs Node.js 26 and pnpm 12.

```bash
git clone https://github.com/animaquill/animaquill.git
cd animaquill
pnpm install
pnpm dev     # http://localhost:5173
```

The editor is a set of static files. [packages/web/Dockerfile](packages/web/Dockerfile) builds it for your own addresses and serves it with Caddy; instructions are at the top of the file. If you changed the code and others use your site, say where your source is with the build argument `AQ_SOURCE_URL`, as the AGPL asks.

[Issues](https://github.com/animaquill/animaquill/issues/new/choose) in English are welcome. We cannot merge outside code yet: that needs a contributor agreement, which is not ready ([CONTRIBUTING.md](CONTRIBUTING.md), Chinese). Please report security problems [privately](SECURITY.md). If you like it, a star helps others find it.

## License

The code is under [AGPL-3.0](LICENSE). **The videos and projects you make are yours**; the license does not cover them.

The third-party code in each version, with its licenses, is listed at `/THIRD_PARTY_LICENSES.txt` on the site. Some code is adapted from [pi-web](https://github.com/agegr/pi-web) (MIT), see [LICENSES](LICENSES).

The songs in the four hand-drawn shorts are included by permission and are not under the AGPL. To use them anywhere else, ask their rights holders: [example-songs.txt](LICENSES/example-songs.txt).

The AnimaQuill name and icon are trademarks of the project. Please replace them in modified versions you distribute, so that nobody takes them for the official one.
