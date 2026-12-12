// Builds themes/sequel.json (Zed) and t3/<id>.json (T3 Code) from the palettes below.
// Run: node scripts/build.mjs
// Every color in the theme derives from a named token, so both variants stay structurally identical.
import { mkdirSync, writeFileSync } from 'node:fs';
import { contrast, over, toOklch, fromOklch, t3InputFill } from './color.mjs';

// Hex alpha suffixes, named by role so opacity levels stay consistent across keys.
const A = { faint: '0A', subtle: '14', soft: '1A', tint: '24', medium: '33', strong: '4D', bold: '66', edge: '73' };
const clear = '#00000000';
const mix = (color, toward, alpha) => over(toward + alpha, color);
// Highlight layers keep the hue of their source color but sit at a fixed low OKLCH
// lightness, so every foreground keeps 4.5:1 on top of them. Highlights differ from
// each other by hue and chroma, not by brightness.
const tint = (color, L, C, alpha = 'FF') => {
  const [, c0, h] = toOklch(color);
  return fromOklch(L, Math.min(C, c0), h) + alpha;
};

// Status colors are shared by both variants. They were chosen in OKLCH so that
// added/deleted/modified stay distinguishable under protanopia, deuteranopia and
// tritanopia (OKLab ΔE ≥ 8 for every pair, 15+ for added vs deleted), and so that
// each reaches 4.5:1 on every surface. See scripts/audit.mjs.
const status = {
  added: '#84D1AF', //   oklch(0.80 0.09 165)
  deleted: '#CC6F61', // oklch(0.645 0.12 30)
  modified: '#E0B771', // oklch(0.80 0.10 80)
  renamed: '#89B1CD', // oklch(0.74 0.06 240)
  conflict: '#DA915F', // oklch(0.72 0.11 55)
  magenta: '#B59AAE',
  cyan: '#8FB3AE',
};

const palettes = {
  'Sequel Ink': {
    bg: '#080808', surface: '#0D0D0C', element: '#1A1816', border: '#2A2723', borderVariant: '#1A1816',
    muted: '#5F594F', dim: '#9A9387', quiet: '#A69F92', text: '#E8E3DB', bright: '#F4F1E9',
    accent: '#B3A58E', accentText: '#B3A58E', selection: tint('#B3A58E', 0.30, 0.02, 'CC'),
    syntax: { keyword: '#D7C9B3', string: '#C8BDAA', type: '#D8D2C7', property: '#CEC7BA', comment: '#938D83', commentDoc: '#A09A8F', constant: '#B3A58E' },
  },
  'Sequel Void': {
    bg: '#070908', surface: '#0D100E', element: '#151816', border: '#252B27', borderVariant: '#151816',
    muted: '#545A55', dim: '#90968F', quiet: '#A8AEA8', text: '#D5D9D3', bright: '#F1F3ED',
    accent: '#55A77A', accentText: '#76C694', selection: tint('#213F30', 0.30, 0.045, 'CC'),
    syntax: { keyword: '#8FC6A4', string: '#C7CEB5', type: '#C0CFC2', property: '#BAC0B8', comment: '#89908A', commentDoc: '#979E97', constant: '#76C694' },
  },
};


function statusGroup(name, color, p) {
  return { [name]: color, [`${name}.background`]: tint(color, 0.22, 0.04), [`${name}.border`]: color + A.edge };
}

function build(name, p) {
  const s = p.syntax;
  const ansi = (key, c) => ({
    [`terminal.ansi.${key}`]: c,
    [`terminal.ansi.bright_${key}`]: mix(c, '#FFFFFF', A.strong),
    [`terminal.ansi.dim_${key}`]: over(c + 'B3', p.bg),
  });
  const vimMode = (mode, bg, fg) => ({ [`vim.${mode}.background`]: bg, [`vim.${mode}.foreground`]: fg });

  const style = {
    'background.appearance': 'opaque',
    accents: [p.accent, s.keyword, p.quiet, s.string, p.dim],

    border: p.border,
    'border.variant': p.borderVariant,
    'border.focused': p.accent,
    'border.selected': p.accent,
    'border.transparent': clear,
    'border.disabled': p.borderVariant,

    background: p.bg,
    'surface.background': p.surface,
    'elevated_surface.background': p.surface,

    'element.background': p.element,
    'element.hover': p.bright + A.faint,
    'element.active': p.border,
    'element.selected': p.border,
    'element.selection_background': p.selection,
    'element.disabled': p.surface,
    'drop_target.background': p.accent + A.tint,
    'drop_target.border': p.accent,
    'ghost_element.background': clear,
    'ghost_element.hover': p.bright + A.faint,
    'ghost_element.active': p.border,
    'ghost_element.selected': p.border,
    'ghost_element.disabled': clear,

    text: p.bright,
    'text.muted': p.quiet,
    'text.placeholder': p.dim,
    'text.disabled': p.muted,
    'text.accent': p.accentText,

    icon: p.text,
    'icon.muted': p.dim,
    'icon.disabled': p.muted,
    'icon.placeholder': p.dim,
    'icon.accent': p.accentText,

    'title_bar.background': p.bg,
    'title_bar.inactive_background': p.bg,
    'status_bar.background': p.bg,
    'toolbar.background': p.bg,
    'tab_bar.background': p.bg,
    'tab.inactive_background': p.surface,
    'tab.active_background': p.bg,

    'panel.background': p.surface,
    'panel.focused_border': p.accent,
    'panel.indent_guide': p.border,
    'panel.indent_guide_active': p.muted,
    'panel.indent_guide_hover': p.dim,
    'panel.overlay_background': p.surface,
    'panel.overlay_hover': mix(p.surface, p.bright, A.faint),
    'pane.focused_border': p.accent,
    'pane_group.border': p.border,

    'scrollbar.thumb.background': p.bright + A.subtle,
    'scrollbar.thumb.hover_background': p.bright + A.tint,
    'scrollbar.thumb.active_background': p.bright + A.strong,
    'scrollbar.thumb.border': clear,
    'scrollbar.track.background': clear,
    'scrollbar.track.border': clear,
    'minimap.thumb.background': p.bright + A.subtle,
    'minimap.thumb.hover_background': p.bright + A.tint,
    'minimap.thumb.active_background': p.bright + A.strong,
    'minimap.thumb.border': clear,

    // Search: all matches take a soft accent tint; the current match switches hue
    // to amber so it is found by hue and lightness, not by a subtle opacity step.
    'search.match_background': tint(p.accent, 0.215, 0.02, 'E6'),
    'search.active_match_background': tint(status.conflict, 0.29, 0.09, 'F2'),

    'editor.foreground': p.text,
    'editor.background': p.bg,
    'editor.gutter.background': p.bg,
    'editor.subheader.background': p.surface,
    'editor.active_line.background': p.bright + '08',
    'editor.highlighted_line.background': p.bright + '0D',
    'editor.debugger_active_line.background': tint(status.modified, 0.23, 0.05),
    'editor.line_number': p.muted,
    'editor.hover_line_number': p.quiet,
    'editor.active_line_number': p.accentText,
    'editor.code_lens.foreground': p.dim,
    'editor.invisible': p.border,
    'editor.wrap_guide': p.border,
    'editor.active_wrap_guide': p.muted,
    'editor.indent_guide': p.border,
    'editor.indent_guide_active': p.muted,
    'editor.document_highlight.read_background': tint(p.accent, 0.21, 0.025),
    'editor.document_highlight.write_background': tint(p.accent, 0.25, 0.04),
    'editor.document_highlight.bracket_background': tint(p.accent, 0.25, 0.04),

    'editor.diff_hunk.added.background': tint(status.added, 0.22, 0.04),
    'editor.diff_hunk.added.hollow_background': tint(status.added, 0.17, 0.02),
    'editor.diff_hunk.added.hollow_border': status.added + A.edge,
    'editor.diff_hunk.deleted.background': tint(status.deleted, 0.22, 0.05),
    'editor.diff_hunk.deleted.hollow_background': tint(status.deleted, 0.17, 0.025),
    'editor.diff_hunk.deleted.hollow_border': status.deleted + A.edge,

    'version_control.added': status.added,
    'version_control.deleted': status.deleted,
    'version_control.modified': status.modified,
    'version_control.renamed': status.renamed,
    'version_control.conflict': status.conflict,
    'version_control.ignored': p.dim,
    'version_control.word_added': tint(status.added, 0.255, 0.07),
    'version_control.word_deleted': tint(status.deleted, 0.27, 0.08),
    'version_control.conflict_marker.ours': tint(status.added, 0.22, 0.04),
    'version_control.conflict_marker.theirs': tint(status.renamed, 0.22, 0.04),

    'debugger.accent': status.deleted,

    'terminal.background': p.bg,
    'terminal.foreground': p.text,
    'terminal.bright_foreground': p.bright,
    'terminal.dim_foreground': p.dim,
    'terminal.ansi.background': p.bg,
    'terminal.ansi.black': p.bg,
    'terminal.ansi.bright_black': p.dim,
    'terminal.ansi.dim_black': p.bg,
    ...ansi('red', status.deleted),
    ...ansi('green', status.added),
    ...ansi('yellow', status.modified),
    ...ansi('blue', status.renamed),
    ...ansi('magenta', status.magenta),
    ...ansi('cyan', status.cyan),
    'terminal.ansi.white': p.text,
    'terminal.ansi.bright_white': p.bright,
    'terminal.ansi.dim_white': p.quiet,

    'link_text.hover': s.keyword,

    ...statusGroup('conflict', status.conflict, p),
    ...statusGroup('created', status.added, p),
    ...statusGroup('deleted', status.deleted, p),
    ...statusGroup('error', status.deleted, p),
    ...statusGroup('hint', p.quiet, p),
    ...statusGroup('info', p.accentText, p),
    ...statusGroup('modified', status.modified, p),
    ...statusGroup('predictive', p.dim, p),
    ...statusGroup('renamed', status.renamed, p),
    ...statusGroup('success', status.added, p),
    ...statusGroup('unreachable', p.dim, p),
    ...statusGroup('warning', status.modified, p),
    hidden: p.dim, 'hidden.background': p.surface, 'hidden.border': p.border,
    ignored: p.dim, 'ignored.background': p.surface, 'ignored.border': p.border,

    // Vim/Helix mode badges: solid fills with dark text. Each mode has a distinct hue
    // and the badge also shows the mode name, so color is never the only cue.
    ...vimMode('normal', p.element, p.bright),
    ...vimMode('insert', status.added, p.bg),
    ...vimMode('replace', status.deleted, p.bg),
    ...vimMode('visual', status.renamed, p.bg),
    ...vimMode('visual_line', status.renamed, p.bg),
    ...vimMode('visual_block', status.renamed, p.bg),
    ...vimMode('helix_normal', p.element, p.bright),
    ...vimMode('helix_select', status.renamed, p.bg),
    'vim.yank.background': tint(p.accent, 0.27, 0.05),
    'vim.helix_jump_label.foreground': status.modified,

    players: [
      { cursor: p.bright, background: p.bright, selection: p.selection },
      ...[p.accent, status.added, status.renamed, status.magenta, status.modified].map((c) => ({ cursor: c, background: c, selection: tint(c, 0.29, 0.05, 'CC') })),
    ],

    syntax: {
      attribute: { color: s.property },
      boolean: { color: s.constant },
      comment: { color: s.comment, font_style: 'italic' },
      'comment.doc': { color: s.commentDoc, font_style: 'italic' },
      constant: { color: s.constant },
      constructor: { color: s.type },
      embedded: { color: p.text },
      emphasis: { color: s.keyword, font_style: 'italic' },
      'emphasis.strong': { color: p.bright, font_weight: 700 },
      enum: { color: s.type },
      function: { color: p.bright },
      hint: { color: p.dim },
      keyword: { color: s.keyword },
      label: { color: s.constant },
      link_text: { color: s.string },
      link_uri: { color: s.constant },
      namespace: { color: p.quiet },
      number: { color: s.constant },
      operator: { color: p.quiet },
      predictive: { color: p.dim, font_style: 'italic' },
      preproc: { color: s.keyword },
      primary: { color: p.text },
      property: { color: s.property },
      punctuation: { color: p.dim },
      'punctuation.bracket': { color: p.quiet },
      'punctuation.delimiter': { color: p.dim },
      'punctuation.list_marker': { color: s.constant },
      'punctuation.special': { color: s.constant },
      string: { color: s.string },
      'string.escape': { color: s.constant },
      'string.regex': { color: s.constant },
      'string.special': { color: s.constant },
      'string.special.symbol': { color: s.constant },
      tag: { color: s.keyword },
      'text.literal': { color: s.string },
      title: { color: p.bright, font_weight: 700 },
      type: { color: s.type },
      variable: { color: p.text },
      'variable.special': { color: s.keyword },
      variant: { color: s.constant },
    },
  };
  return { name, appearance: 'dark', style };
}

const theme = {
  $schema: 'https://zed.dev/schema/themes/v0.2.0.json',
  name: 'Sequel',
  author: 'Sequel',
  themes: Object.entries(palettes).map(([name, p]) => build(name, p)),
};

writeFileSync(new URL('../themes/sequel.json', import.meta.url), JSON.stringify(theme, null, 2) + '\n');

// Raise a color's OKLCH lightness until it reaches `ratio` on every background.
const raise = (color, backgrounds, ratio) => {
  const [L, C, H] = toOklch(color);
  for (let l = L; l <= 1; l += 0.005) {
    const candidate = fromOklch(l, C, H);
    if (backgrounds.every((b) => contrast(candidate, b) >= ratio)) return candidate;
  }
  throw new Error(`${color} cannot reach ${ratio}:1`);
};
// Elevation: even OKLCH lightness steps above the background, in the hue and chroma of the
// palette's element color, so panels, cards and menus separate without borders.
const lift = (p, dL) => { const [L] = toOklch(p.bg); const [, C, H] = toOklch(p.element); return fromOklch(L + dL, C, H); };

function buildT3(name, p) {
  const surface = lift(p, 0.035), raised = lift(p, 0.07), overlay = lift(p, 0.105), active = lift(p, 0.1);
  const surfaces = [p.bg, surface, raised, overlay];
  // Zed's selection, opaque and 0.03 lighter, so a selected row stands apart from a hovered one.
  const [sL, sC, sH] = toOklch(over(p.selection, p.bg));
  const selection = fromOklch(sL + 0.03, sC, sH);
  // Dividers stay quiet; the input edge identifies a control, so it reaches 3:1 (WCAG 2.2 SC 1.4.11).
  const input = raise(p.border, [p.bg, surface, raised], 3);
  const muted = raise(p.dim, surfaces, 4.5);
  return {
    name,
    appearance: 'dark',
    version: 1,
    canvas: p.bg,
    accent: p.accent,
    colors: {
      chrome: p.bg, surface, surfaceRaised: raised, surfaceOverlay: overlay,
      text: p.text, textMuted: muted, border: p.border, input, focus: p.accent,
      accentForeground: p.bg, accentSurface: selection, accentSurfaceForeground: p.bright,
      muted: raised, mutedForeground: muted, iconMuted: muted, secondaryLabel: p.quiet,
      placeholder: raise(p.dim, surfaces.map((s) => t3InputFill(input, s)), 4.5),
      error: status.deleted, warning: status.modified,
      messageSurface: raised, messageForeground: p.bright,
      codeBackground: surface, codeForeground: p.text,
      searchMatchBackground: selection, searchMatchForeground: p.bright,
      searchMatchActiveBackground: p.accent, searchMatchActiveForeground: p.bg,
      sidebar: surface, sidebarForeground: p.text, sidebarBorder: raised, sidebarControlSurface: raised,
      sidebarRowHover: raised, sidebarRowActive: active, sidebarRowSelected: selection,
      sidebarMutedForeground: raise(p.dim, [surface, raised, active, selection], 4.5),
      terminalBackground: p.bg, terminalForeground: p.text, terminalCursor: p.bright, terminalSelection: selection,
    },
  };
}

const t3Dir = new URL('../t3/', import.meta.url);
mkdirSync(t3Dir, { recursive: true });
for (const [name, p] of Object.entries(palettes)) {
  const id = name.toLowerCase().replace(/\s+/g, '-');
  writeFileSync(new URL(`${id}.json`, t3Dir), JSON.stringify(buildT3(name, p), null, 2) + '\n');
}
export { palettes, status };
