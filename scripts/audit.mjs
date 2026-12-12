// Audits themes/sequel.json and the T3 Code themes in t3/. Run: node scripts/audit.mjs scripts/zed-theme-keys.txt
// zed-theme-keys.txt lists the serde names in zed-industries/zed crates/settings_content/src/theme.rs
// and crates/theme/src/schema.rs (snapshot taken 2026-09-30); refresh it when Zed adds theme keys.
//  - WCAG 2.2 SC 1.4.3: text and syntax colors reach 4.5:1 on the surfaces they appear on,
//    including translucent highlights composited over the editor background.
//  - WCAG 2.2 SC 1.4.11: meaningful UI indicators reach 3:1 against their surroundings.
//  - Color-vision deficiency: status pairs stay apart (OKLab ΔE) under Machado 2009 simulation.
// Exits non-zero on any failure.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { contrast, over, simulate, deltaE, t3InputFill } from './color.mjs';

const theme = JSON.parse(readFileSync(new URL('../themes/sequel.json', import.meta.url), 'utf8'));
let failures = 0;
const check = (ok, label, value) => {
  if (!ok) failures++;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}${value !== undefined ? `  ${value}` : ''}`);
};

for (const { name, style: st } of theme.themes) {
  console.log(`\n== ${name}`);
  const bg = st['editor.background'];
  const surfaces = { editor: bg, panel: st['panel.background'], element: st['element.background'] };

  const textKeys = ['text', 'text.muted', 'text.placeholder', 'text.accent', 'editor.foreground', 'editor.code_lens.foreground', 'link_text.hover', 'vim.helix_jump_label.foreground'];
  const statusKeys = ['error', 'warning', 'success', 'info', 'hint', 'created', 'deleted', 'modified', 'renamed', 'conflict', 'predictive', 'unreachable', 'hidden', 'ignored'];
  const vcsKeys = Object.keys(st).filter((k) => /^version_control\.[a-z]+$/.test(k));
  for (const k of [...textKeys, ...statusKeys, ...vcsKeys]) {
    const min = Math.min(...Object.values(surfaces).map((s) => contrast(st[k], s)));
    check(min >= 4.5, `text  ${k} on all surfaces`, min.toFixed(2));
  }

  const syntax = Object.entries(st.syntax).map(([k, v]) => [k, v.color]);
  const minOn = (layer) => { const b = over(layer, bg); return Math.min(...syntax.map(([, c]) => contrast(c, b))); };
  const worstOn = (layer) => { const b = over(layer, bg); return syntax.reduce((w, [k, c]) => (contrast(c, b) < w[1] ? [k, contrast(c, b)] : w), ['', 99]); };
  for (const [k, c] of syntax) check(contrast(c, bg) >= 4.5, `syntax ${k}`, contrast(c, bg).toFixed(2));

  const highlights = [
    'players.0.selection', 'search.match_background', 'search.active_match_background', 'editor.active_line.background',
    'editor.document_highlight.write_background', 'editor.diff_hunk.added.background', 'editor.diff_hunk.deleted.background',
    'version_control.word_added', 'version_control.word_deleted', 'version_control.conflict_marker.ours',
    'version_control.conflict_marker.theirs', 'editor.debugger_active_line.background', 'vim.yank.background',
  ];
  for (const k of highlights) {
    const layer = k === 'players.0.selection' ? st.players[0].selection : st[k];
    const [worstKey, worst] = worstOn(layer);
    check(minOn(layer) >= 4.5, `syntax over ${k}`, `${worst.toFixed(2)} (${worstKey})`);
  }

  for (const mode of ['normal', 'insert', 'replace', 'visual', 'visual_line', 'visual_block', 'helix_normal', 'helix_select']) {
    const r = contrast(st[`vim.${mode}.foreground`], st[`vim.${mode}.background`]);
    check(r >= 4.5, `vim.${mode} badge text`, r.toFixed(2));
  }
  for (const k of ['terminal.ansi.red', 'terminal.ansi.green', 'terminal.ansi.yellow', 'terminal.ansi.blue', 'terminal.ansi.magenta', 'terminal.ansi.cyan', 'terminal.ansi.white', 'terminal.foreground']) {
    check(contrast(st[k], bg) >= 4.5, `terminal ${k}`, contrast(st[k], bg).toFixed(2));
  }
  check(contrast(st['terminal.ansi.bright_black'], bg) >= 3, 'terminal.ansi.bright_black (autosuggest) ≥3', contrast(st['terminal.ansi.bright_black'], bg).toFixed(2));

  for (const k of ['border.focused', 'drop_target.border', 'icon.muted', 'icon', 'editor.active_line_number']) {
    const min = Math.min(...Object.values(surfaces).map((s) => contrast(st[k], s)));
    check(min >= 3, `non-text ${k}`, min.toFixed(2));
  }
  const selection = over(st.players[0].selection, bg);
  check(deltaE(selection, bg) >= 8, 'selection visibly differs from background (ΔE)', deltaE(selection, bg).toFixed(1));
  const match = over(st['search.match_background'], bg), active = over(st['search.active_match_background'], bg);
  check(deltaE(match, active) >= 10, 'active search match differs from other matches (ΔE)', deltaE(match, active).toFixed(1));

  const pairs = [['created', 'deleted', 12], ['created', 'modified', 8], ['deleted', 'modified', 8], ['modified', 'renamed', 8], ['error', 'warning', 8]];
  for (const type of ['normal', 'protan', 'deutan', 'tritan']) {
    const f = (c) => (type === 'normal' ? c : simulate(c, type));
    for (const [a, b, min] of pairs) {
      const d = deltaE(f(st[a]), f(st[b]));
      check(d >= min, `cvd ${type.padEnd(6)} ${a} vs ${b} (ΔE ≥ ${min})`, d.toFixed(1));
    }
  }

  const keysFile = process.argv[2];
  if (keysFile && existsSync(keysFile)) {
    const ignore = new Set(['experimental.theme_overrides', 'unstable.ui_density', 'scrollbar_thumb.background']);
    const known = readFileSync(keysFile, 'utf8').trim().split(/\r?\n/).filter((k) => !ignore.has(k));
    const used = new Set([...Object.keys(st), ...Object.keys(st.syntax)]);
    const missing = known.filter((k) => !used.has(k));
    check(missing.length === 0, 'coverage of Zed theme keys', missing.join(', ') || `${known.length} keys`);
  }
}

// T3 Code themes (t3/*.json): the same thresholds on the color roles T3 Code draws together.
const t3Dir = new URL('../t3/', import.meta.url);
const t3Files = readdirSync(t3Dir).filter((f) => f.endsWith('.json')).sort();
check(t3Files.length === Object.keys(theme.themes).length, 'one T3 Code theme per Zed theme', t3Files.join(', '));
for (const file of t3Files) {
  const t = JSON.parse(readFileSync(new URL(file, t3Dir), 'utf8'));
  const c = { ...t.colors, canvas: t.canvas, accent: t.accent };
  console.log(`\n== T3 Code: ${t.name} (${file})`);
  const surfaces = ['canvas', 'surface', 'surfaceRaised', 'surfaceOverlay'];
  const rows = ['sidebar', 'sidebarRowHover', 'sidebarRowActive', 'sidebarRowSelected'];
  const text = [
    ...['text', 'textMuted', 'mutedForeground', 'error', 'warning'].flatMap((fg) => surfaces.map((bg) => [fg, bg])),
    ...['sidebarForeground', 'sidebarMutedForeground'].flatMap((fg) => rows.map((bg) => [fg, bg])),
    ['messageForeground', 'messageSurface'], ['accentForeground', 'accent'], ['accentSurfaceForeground', 'accentSurface'],
    ['codeForeground', 'codeBackground'], ['terminalForeground', 'terminalBackground'], ['terminalForeground', 'terminalSelection'],
    ['searchMatchForeground', 'searchMatchBackground'], ['searchMatchActiveForeground', 'searchMatchActiveBackground'],
  ];
  for (const [fg, bg] of text) check(contrast(c[fg], c[bg]) >= 4.5, `text  ${fg} on ${bg}`, contrast(c[fg], c[bg]).toFixed(2));
  for (const bg of surfaces) {
    const fill = t3InputFill(c.input, c[bg]);
    check(contrast(c.placeholder, fill) >= 4.5, `text  placeholder on input fill over ${bg}`, contrast(c.placeholder, fill).toFixed(2));
  }
  for (const [fg, bg] of [['input', 'canvas'], ['input', 'surface'], ['input', 'surfaceRaised'], ['focus', 'canvas'], ['focus', 'surfaceOverlay'], ['iconMuted', 'surfaceRaised']]) {
    check(contrast(c[fg], c[bg]) >= 3, `non-text ${fg} on ${bg}`, contrast(c[fg], c[bg]).toFixed(2));
  }
  for (let i = 1; i < surfaces.length; i++) {
    const d = deltaE(c[surfaces[i]], c[surfaces[i - 1]]);
    check(d >= 2, `elevation ${surfaces[i]} differs from ${surfaces[i - 1]} (ΔE ≥ 2)`, d.toFixed(1));
  }
  check(deltaE(c.sidebarRowSelected, c.sidebarRowHover) >= 8, 'selected row differs from hovered row (ΔE ≥ 8)', deltaE(c.sidebarRowSelected, c.sidebarRowHover).toFixed(1));
}

console.log(`\n${failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`}`);
process.exit(failures === 0 ? 0 : 1);
