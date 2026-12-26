// 编辑器的样式。写在这里面，不用等样式文件载入。
import { GLYPHS } from "./icons.js";

/** 名字都以 ed- 开头。--dark、--glow、--edge、--at 是片段上那盏灯，由 clip.lamp 写。 */
export const CSS = `
.ed { position:absolute; left:0; top:0; width:1080px; height:1920px; transform-origin:0 0; background:#171717; color:#d6d6d6;
  font:400 26px/36px "Noto Sans SC",sans-serif; letter-spacing:0; text-align:left; white-space:nowrap; font-kerning:none; }
.ed, .ed * { box-sizing:border-box; }
.ed-panel { position:absolute; left:0; width:1080px; background:#252525; }
.ed-flow { display:flex; align-items:center; }
.ed-free { position:absolute; }
.ed-icon { flex:none; display:block; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; overflow:visible; }
.ed-digits { font-family:"AQ B612","Noto Sans SC",sans-serif; font-variant-numeric:tabular-nums; }
.ed-right { margin-left:auto !important; }
.ed-title { top:0; height:76px; background:#171717; padding:0 16px 0 26px; }
.ed-logo { flex:none; fill:#f7f7f7; margin-right:22px; }
.ed-menu { padding:0 15px; }
.ed-export { display:flex; align-items:center; gap:12px; height:52px; padding:0 24px; margin-left:14px; color:#121212; background:#e4e4e4; border-radius:8px; }
.ed-tool { display:flex; align-items:center; gap:8px; height:48px; padding:0 9px; border-radius:8px; }
.ed-tool[data-on], .ed-pressed { color:#f7f7f7; background:#4a4a4a; }
.ed-tool[data-switch] { color:#ababab; border-bottom:4px solid transparent; border-radius:8px 8px 0 0; }
.ed-tool[data-switch="on"] { color:#f7f7f7; border-bottom-color:#f7f7f7; }
.ed-tool[data-off] { color:#ababab; opacity:.5; }
.ed-zone { display:flex; align-items:center; gap:3px; padding:0 9px; }
.ed-zone + .ed-zone { border-left:2px solid #383838; }
.ed-tab { position:absolute; left:16px; top:0; height:64px; display:flex; align-items:center; gap:14px; padding:0 18px 0 20px; color:#f7f7f7; }
.ed-tab::after { content:""; position:absolute; left:0; right:0; bottom:0; height:4px; background:#f7f7f7; }
.ed-stage { position:absolute; left:0; top:144px; width:1080px; height:784px; background:#0d0d0d; }
.ed-monitor { position:absolute; left:324px; top:152px; width:1080px; height:1920px; transform:scale(.4); transform-origin:0 0; overflow:hidden; background:#000; color:#000;
  font:400 16px/normal "Noto Sans SC",sans-serif; white-space:normal; font-kerning:auto; }
.ed-now { color:#ff6a45; font-weight:700; }
.ed-timeline { position:absolute; left:0; top:996px; width:1080px; height:452px; background:#171717; z-index:2; }
.ed-heads { position:absolute; left:0; top:64px; width:216px; height:388px; background:#252525; border-right:2px solid #383838; }
.ed-head { display:flex; align-items:center; padding:0 8px 0 16px; border-bottom:2px solid #383838; color:#ababab; }
.ed-head b { flex:1; font-weight:400; color:#d6d6d6; }
.ed-head .ed-icon { margin:0 7px; }
.ed-head[data-solo]::after { content:"S"; width:26px; text-align:center; }
.ed-lane { position:absolute; left:216px; width:864px; background:#202020; border-bottom:2px solid #171717; }
.ed-clip { position:absolute; border-radius:4px; overflow:hidden; transform-origin:50% 50%; }
.ed-name { position:relative; display:flex; align-items:center; gap:8px; height:32px; padding-left:12px; font-size:24px; line-height:32px; color:#fff; padding-top:3px; box-shadow:inset 0 4px #c8e98c; } /* 顶上一条绿线：AI 做的 */
.ed-name[data-glyph]::before { content:""; flex:none; width:24px; height:24px; background:currentColor; }
${Object.entries(GLYPHS)
  .map(([name, d]) => `.ed-name[data-glyph="${name}"]::before { clip-path:path("${d}"); }`)
  .join("\n")}
.ed-name[data-mark] { padding:3px 0 0; justify-content:center; }
.ed-film { position:absolute; left:0; right:0; bottom:0; top:32px; overflow:hidden; background:#1d1a22; }
.ed-film img { position:absolute; top:0; height:100%; object-fit:cover; max-width:none; }
.ed-wave { position:absolute; left:0; top:32px; display:block; }
.ed-clip[data-sound]::after { content:""; position:absolute; left:0; right:0; top:var(--line); height:2px; background:#ffffffd9; }
.ed-clip::before { content:""; position:absolute; inset:0; z-index:2; border-radius:4px; background:linear-gradient(rgb(244 255 223 / var(--glow,0)),rgb(200 233 140 / var(--glow,0))),rgb(23 23 23 / var(--dark,0)); }
.ed-clip[data-lit] { box-shadow:0 0 26px 3px rgb(200 233 140 / calc(var(--edge) * .5)); }
.ed-clip[data-lit]::before { box-shadow:inset 0 0 0 2px rgb(228 250 184 / var(--edge)); }
.ed-clip[data-wide]::before { background:linear-gradient(90deg,#c8e98c00 calc(var(--at,0%) - 300px),rgb(222 246 174 / var(--glow,0)) var(--at,0%),#c8e98c00 calc(var(--at,0%) + 50px)),rgb(23 23 23 / var(--dark,0)); } /* 很长的片段：光沿着它从左跑到右，不整条一起亮 */
.ed-clip[data-wide][data-lit] { box-shadow:0 0 18px 1px rgb(200 233 140 / calc(var(--edge) * .22)); }
.ed-clip[data-wide][data-lit]::before { box-shadow:none; }
.ed-playhead { position:absolute; left:0; top:32px; width:0; height:420px; }
.ed-playhead svg { position:absolute; left:-15px; top:0; display:block; overflow:visible; }
.ed-step { position:absolute; left:28px; right:28px; height:36px; display:flex; align-items:center; gap:14px; color:#ababab; }
.ed-step[data-state="now"] { color:#f7f7f7; }
.ed-step[data-state="now"] .ed-icon { color:#c8e98c; }
.ed-card { position:absolute; left:16px; top:1634px; width:1048px; height:228px; background:#181818; border:2px solid #383838; border-radius:12px; box-shadow:inset 0 3px 8px #00000059, 0 1px 0 #ffffff0a; }
.ed-signal { position:absolute; left:28px; top:1617px; width:1024px; height:36px; display:block; overflow:hidden; fill:none; stroke-linecap:round; stroke-linejoin:round; }
.ed-tag { position:absolute; left:16px; top:16px; height:40px; padding:0 10px; display:flex; align-items:center; gap:6px; font-size:22px; color:#d6d6d6; border:2px solid #383838; border-radius:8px; }
.ed-tag .ed-icon { color:#ababab; }
.ed-tag .ed-icon:last-child { margin-left:10px; }
.ed-hint { position:absolute; left:20px; top:66px; line-height:40px; color:#ababab; }
.ed-plus { position:absolute; left:16px; top:158px; width:52px; height:52px; display:grid; place-items:center; color:#ababab; border:2px solid #383838; border-radius:50%; }
.ed-model { position:absolute; right:84px; top:156px; height:56px; display:flex; align-items:center; gap:6px; color:#ababab; }
.ed-send { position:absolute; left:972px; top:156px; width:56px; height:56px; display:grid; place-items:center; color:#f7f7f7; background:#313131; border-radius:50%; box-shadow:inset 0 0 0 2px #383838; }
.ed-send .ed-icon { stroke-width:2.4; fill:currentColor; transform:scale(.8); }
.ed-status { top:1876px; height:44px; background:#171717; padding:0 24px; gap:28px; font-size:22px; color:#ababab; }
.ed-status span { display:flex; align-items:center; gap:8px; }
.ed-status > .ed-digits { position:relative; top:2.5px; }
`;
