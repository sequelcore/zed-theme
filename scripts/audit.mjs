// Audits themes/sequel.json. Run: node scripts/audit.mjs scripts/zed-theme-keys.txt
// zed-theme-keys.txt lists the serde names in zed-industries/zed crates/settings_content/src/theme.rs
// and crates/theme/src/schema.rs (snapshot taken 2026-09-30); refresh it when Zed adds theme keys.
//  - WCAG 2.2 SC 1.4.3: text and syntax colors reach 4.5:1 on the surfaces they appear on,
//    including translucent highlights composited over the editor background.
//  - WCAG 2.2 SC 1.4.11: meaningful UI indicators reach 3:1 against their surroundings.
//  - Color-vision deficiency: status pairs stay apart (OKLab ΔE) under Machado 2009 simulation.
// Exits non-zero on any failure.
import { readFileSync, existsSync } from 'node:fs';
import { contrast, over, simulate, deltaE } from './color.mjs';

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

console.log(`\n${failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`}`);
process.exit(failures === 0 ? 0 : 1);
