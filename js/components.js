// js/components.js — the component registry: defaults, inspector schema, palette metadata.

import { ICON_NAMES } from './icons.js';

const iconField = (key, label, extra = {}) => ({ key, label, kind: 'icon', options: ['', ...ICON_NAMES], ...extra });

export const GROUPS = ['Layout', 'Controls', 'Inputs', 'Display'];

export const DEFAULT_STYLE = {
  span: 'full', bg: '', accent: '', text: '', border: '', borderW: 0, radius: null,
  padding: null, fontSize: null, fontWeight: '', opacity: 1, glow: 0, icon: '', align: 'left',
};

export const STYLE_SCHEMA = [
  { key: 'span', label: 'Width', kind: 'select', options: [['full', 'Full width'], ['half', 'Half width (2 columns)']] },
  { key: 'align', label: 'Alignment', kind: 'select', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
  { key: 'bg', label: 'Background override', kind: 'color' },
  { key: 'accent', label: 'Accent override', kind: 'color' },
  { key: 'text', label: 'Text color override', kind: 'color' },
  { key: 'border', label: 'Border color', kind: 'color' },
  { key: 'borderW', label: 'Border width', kind: 'range', min: 0, max: 6, step: 1 },
  { key: 'radius', label: 'Corner radius (blank = theme)', kind: 'number', min: 0, max: 60, step: 1, nullable: true },
  { key: 'padding', label: 'Padding (blank = theme)', kind: 'number', min: 0, max: 40, step: 1, nullable: true },
  { key: 'fontSize', label: 'Font size (blank = theme)', kind: 'number', min: 9, max: 32, step: 1, nullable: true },
  { key: 'fontWeight', label: 'Weight', kind: 'select', options: [['', 'Theme default'], ['500', 'Medium 500'], ['600', 'Semibold 600'], ['700', 'Bold 700'], ['800', 'Extrabold 800']] },
  iconField('icon', 'Icon override'),
  { key: 'opacity', label: 'Opacity', kind: 'range', min: 0.1, max: 1, step: 0.05 },
  { key: 'glow', label: 'Glow', kind: 'range', min: 0, max: 1.5, step: 0.05 },
];

export const COMPONENTS = {
  section: {
    type: 'section', name: 'Section', group: 'Layout', icon: 'hash',
    hint: 'Big header that divides a page into blocks.',
    defaults: { label: 'Section', subtitle: '', icon: 'layers' },
    schema: [
      { key: 'label', label: 'Title', kind: 'text' },
      { key: 'subtitle', label: 'Subtitle', kind: 'text' },
      iconField('icon', 'Icon'),
    ],
  },
  divider: {
    type: 'divider', name: 'Divider', group: 'Layout', icon: 'minus',
    hint: 'Hairline separator with optional caption.',
    defaults: { label: '' },
    schema: [{ key: 'label', label: 'Caption (optional)', kind: 'text' }],
  },
  label: {
    type: 'label', name: 'Label', group: 'Layout', icon: 'type',
    hint: 'Single line of text.',
    defaults: { text: 'Label text', bold: false, align: 'left', icon: '' },
    schema: [
      { key: 'text', label: 'Text', kind: 'text' },
      { key: 'bold', label: 'Bold', kind: 'bool' },
      { key: 'align', label: 'Text align', kind: 'select', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
      iconField('icon', 'Icon'),
    ],
  },
  paragraph: {
    type: 'paragraph', name: 'Paragraph', group: 'Layout', icon: 'align',
    hint: 'Titled descriptive text block.',
    defaults: { title: 'About this script', text: 'Explain what this section does, what the user should expect, and any tips worth knowing before they flip a switch.' },
    schema: [
      { key: 'title', label: 'Title', kind: 'text' },
      { key: 'text', label: 'Body', kind: 'textarea' },
    ],
  },
  callout: {
    type: 'callout', name: 'Callout', group: 'Layout', icon: 'info',
    hint: 'Tinted info banner — great for warnings and release notes.',
    defaults: { title: 'Heads up', text: 'This build is experimental. Report bugs in the Discord thread.', tone: 'accent', icon: 'info' },
    schema: [
      { key: 'title', label: 'Title', kind: 'text' },
      { key: 'text', label: 'Body', kind: 'textarea' },
      { key: 'tone', label: 'Tone', kind: 'select', options: [['accent', 'Accent'], ['success', 'Success'], ['warning', 'Warning'], ['danger', 'Danger']] },
      iconField('icon', 'Icon'),
    ],
  },
  badge: {
    type: 'badge', name: 'Badge', group: 'Display', icon: 'badge',
    hint: 'Tiny pill tag.',
    defaults: { text: 'NEW', tone: 'accent', icon: 'sparkles' },
    schema: [
      { key: 'text', label: 'Text', kind: 'text' },
      { key: 'tone', label: 'Tone', kind: 'select', options: [['accent', 'Accent'], ['success', 'Success'], ['warning', 'Warning'], ['danger', 'Danger'], ['neutral', 'Neutral']] },
      iconField('icon', 'Icon'),
    ],
  },
  image: {
    type: 'image', name: 'Image', group: 'Display', icon: 'image',
    hint: 'Banner or illustration from a Roblox asset ID.',
    defaults: { src: '', height: 120, fit: 'cover', caption: '' },
    schema: [
      { key: 'src', label: 'Asset ID or URL', kind: 'text', placeholder: 'rbxassetid://1234567890' },
      { key: 'height', label: 'Height (px)', kind: 'range', min: 40, max: 320, step: 2 },
      { key: 'fit', label: 'Scaling', kind: 'select', options: [['cover', 'Cover (crop)'], ['contain', 'Contain (fit)']] },
      { key: 'caption', label: 'Caption under image', kind: 'text' },
    ],
  },
  stat: {
    type: 'stat', name: 'Stat Card', group: 'Display', icon: 'activity',
    hint: 'KPI tile with label, big value and trend.',
    defaults: { label: 'Active users', value: '12,480', icon: 'activity', trend: '+8.2%', tone: 'accent' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'value', label: 'Value', kind: 'text' },
      { key: 'trend', label: 'Trend (top right)', kind: 'text' },
      { key: 'tone', label: 'Tone', kind: 'select', options: [['accent', 'Accent'], ['success', 'Success'], ['warning', 'Warning'], ['danger', 'Danger']] },
      iconField('icon', 'Icon'),
    ],
  },
  profile: {
    type: 'profile', name: 'Profile Card', group: 'Display', icon: 'user',
    hint: 'Live Roblox profile — avatar, display name, @username and status.',
    defaults: {
      layout: 'card', showAvatar: true, showDisplay: true, showUsername: true, showStatus: true,
      showId: false, showBadges: true, statusText: 'Online', userId: 0, fallbackName: 'RobloxPlayer',
    },
    schema: [
      { key: 'layout', label: 'Layout', kind: 'select', options: [['card', 'Card'], ['row', 'Row'], ['compact', 'Compact chip']] },
      { key: 'userId', label: 'Roblox UserId (0 = local player)', kind: 'number', min: 0, step: 1 },
      { key: 'fallbackName', label: 'Designer placeholder name', kind: 'text' },
      { key: 'statusText', label: 'Status text', kind: 'text' },
      { key: 'showAvatar', label: 'Show avatar', kind: 'bool' },
      { key: 'showDisplay', label: 'Show display name', kind: 'bool' },
      { key: 'showUsername', label: 'Show @username', kind: 'bool' },
      { key: 'showStatus', label: 'Show status dot', kind: 'bool' },
      { key: 'showId', label: 'Show user ID', kind: 'bool' },
      { key: 'showBadges', label: 'Show badge chips', kind: 'bool' },
    ],
  },
  progress: {
    type: 'progress', name: 'Progress Bar', group: 'Display', icon: 'gauge',
    hint: 'Animated fill bar with label and value.',
    defaults: { label: 'Loading assets', value: 64, max: 100, suffix: '%', icon: 'zap' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'value', label: 'Value', kind: 'number', step: 1 },
      { key: 'max', label: 'Maximum', kind: 'number', min: 1, step: 1 },
      { key: 'suffix', label: 'Suffix', kind: 'text' },
      iconField('icon', 'Icon'),
    ],
  },
  button: {
    type: 'button', name: 'Button', group: 'Controls', icon: 'pointer',
    hint: 'Clickable action with ripple, glow and click sound.',
    defaults: { label: 'Continue', icon: 'zap', desc: '', variant: 'accent' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'desc', label: 'Sub-label', kind: 'text' },
      iconField('icon', 'Icon'),
      { key: 'variant', label: 'Variant', kind: 'select', options: [['accent', 'Accent gradient'], ['ghost', 'Ghost (subtle)'], ['outline', 'Outline'], ['danger', 'Danger']] },
    ],
  },
  toggle: {
    type: 'toggle', name: 'Toggle', group: 'Controls', icon: 'toggle',
    hint: 'Boolean switch. Bind it to a variable and it writes there.',
    defaults: { label: 'Enable feature', desc: 'Short explanation of what this switch does.', icon: '', default: false },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'desc', label: 'Description', kind: 'text' },
      iconField('icon', 'Icon'),
      { key: 'default', label: 'Default state', kind: 'bool' },
    ],
  },
  slider: {
    type: 'slider', name: 'Slider', group: 'Controls', icon: 'sliders',
    hint: 'Numeric range with live value readout.',
    defaults: { label: 'Volume', min: 0, max: 100, step: 1, default: 50, suffix: '%', decimals: 0, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'min', label: 'Minimum', kind: 'number', step: 1 },
      { key: 'max', label: 'Maximum', kind: 'number', step: 1 },
      { key: 'step', label: 'Step', kind: 'number', min: 0.0001, step: 0.1 },
      { key: 'default', label: 'Default value', kind: 'number', step: 0.1 },
      { key: 'decimals', label: 'Decimal places', kind: 'range', min: 0, max: 4, step: 1 },
      { key: 'suffix', label: 'Suffix', kind: 'text' },
      iconField('icon', 'Icon'),
    ],
  },
  dropdown: {
    type: 'dropdown', name: 'Dropdown', group: 'Controls', icon: 'chevron',
    hint: 'Pick one option from a list; optional search box.',
    defaults: { label: 'Select option', options: ['Option A', 'Option B', 'Option C'], default: 'Option A', search: false, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'options', label: 'Options (one per line)', kind: 'lines' },
      { key: 'default', label: 'Default option', kind: 'text' },
      { key: 'search', label: 'Searchable list', kind: 'bool' },
      iconField('icon', 'Icon'),
    ],
  },
  keybind: {
    type: 'keybind', name: 'Keybind', group: 'Controls', icon: 'keyboard',
    hint: 'Listens for a key press and stores the pressed key.',
    defaults: { label: 'Toggle key', default: 'RightShift', mode: 'Toggle', icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'default', label: 'Default key', kind: 'text', placeholder: 'RightShift' },
      { key: 'mode', label: 'Mode', kind: 'select', options: [['Toggle', 'Toggle'], ['Hold', 'Hold'], ['Always', 'Always']] },
      iconField('icon', 'Icon'),
    ],
  },
  input: {
    type: 'input', name: 'Text Input', group: 'Inputs', icon: 'type',
    hint: 'Single-line text box.',
    defaults: { label: 'Display name', placeholder: 'Type a name...', default: '', clearOnFocus: false, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'placeholder', label: 'Placeholder', kind: 'text' },
      { key: 'default', label: 'Default value', kind: 'text' },
      { key: 'clearOnFocus', label: 'Clear on focus', kind: 'bool' },
      iconField('icon', 'Icon'),
    ],
  },
  textarea: {
    type: 'textarea', name: 'Text Area', group: 'Inputs', icon: 'align',
    hint: 'Multi-line text box for lists, notes, webhooks.',
    defaults: { label: 'Notes', placeholder: 'Write something...', default: '', lines: 3, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'placeholder', label: 'Placeholder', kind: 'text' },
      { key: 'default', label: 'Default value', kind: 'textarea' },
      { key: 'lines', label: 'Visible lines', kind: 'range', min: 2, max: 10, step: 1 },
      iconField('icon', 'Icon'),
    ],
  },
  colorpicker: {
    type: 'colorpicker', name: 'Color Picker', group: 'Inputs', icon: 'palette',
    hint: 'HSV picker with hex input — returns a Color3.',
    defaults: { label: 'Highlight color', default: '#ff5c1c', icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'default', label: 'Default color', kind: 'color' },
      iconField('icon', 'Icon'),
    ],
  },
  spacer: {
    type: 'spacer', name: 'Spacer', group: 'Layout', icon: 'space',
    hint: 'Empty vertical space to breathe between blocks.',
    defaults: { height: 24 },
    schema: [{ key: 'height', label: 'Height (px)', kind: 'range', min: 4, max: 160, step: 2 }],
  },
  checkbox: {
    type: 'checkbox', name: 'Checkbox', group: 'Controls', icon: 'check',
    hint: 'Classic tick box — compact alternative to a toggle.',
    defaults: { label: 'Remember this choice', desc: '', checked: false, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'desc', label: 'Description', kind: 'text' },
      { key: 'checked', label: 'Default checked', kind: 'bool' },
      iconField('icon', 'Icon'),
    ],
  },
  radiogroup: {
    type: 'radiogroup', name: 'Radio Group', group: 'Controls', icon: 'dot',
    hint: 'Pick exactly one option from a visible list.',
    defaults: { label: 'Difficulty', options: ['Easy', 'Normal', 'Hard'], default: 'Normal', inline: false, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'options', label: 'Options (one per line)', kind: 'lines' },
      { key: 'default', label: 'Default option', kind: 'text' },
      { key: 'inline', label: 'Lay out horizontally', kind: 'bool' },
      iconField('icon', 'Icon'),
    ],
  },
  segmented: {
    type: 'segmented', name: 'Segmented Control', group: 'Controls', icon: 'panel',
    hint: 'Pill switcher with every option visible at once.',
    defaults: { label: 'Quality', options: ['Low', 'Medium', 'High', 'Ultra'], default: 'Medium', icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'options', label: 'Options (one per line)', kind: 'lines' },
      { key: 'default', label: 'Default option', kind: 'text' },
      iconField('icon', 'Icon'),
    ],
  },
  multiselect: {
    type: 'multiselect', name: 'Multi Select', group: 'Controls', icon: 'list',
    hint: 'Checklist dropdown that returns a table of selected options.',
    defaults: { label: 'Features', options: ['Auto save', 'Cloud sync', 'Notifications', 'Beta builds'], default: ['Auto save', 'Notifications'], search: false, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'options', label: 'Options (one per line)', kind: 'lines' },
      { key: 'default', label: 'Default selected (one per line)', kind: 'lines' },
      { key: 'search', label: 'Searchable list', kind: 'bool' },
      iconField('icon', 'Icon'),
    ],
  },
  tags: {
    type: 'tags', name: 'Tag Select', group: 'Controls', icon: 'tags',
    hint: 'Chip picker — select several tags, or one when single mode is on.',
    defaults: { label: 'Favorite genres', options: ['Action', 'Adventure', 'Racing', 'Puzzle', 'RPG'], default: ['Action', 'RPG'], multi: true, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'options', label: 'Tags (one per line)', kind: 'lines' },
      { key: 'default', label: 'Default selected (one per line)', kind: 'lines' },
      { key: 'multi', label: 'Allow multiple', kind: 'bool' },
      iconField('icon', 'Icon'),
    ],
  },
  stepper: {
    type: 'stepper', name: 'Number Stepper', group: 'Inputs', icon: 'hash',
    hint: 'Numeric field with minus and plus buttons.',
    defaults: { label: 'Max players', value: 16, min: 1, max: 64, step: 1, suffix: '', icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'value', label: 'Default value', kind: 'number', step: 1 },
      { key: 'min', label: 'Minimum', kind: 'number', step: 1 },
      { key: 'max', label: 'Maximum', kind: 'number', step: 1 },
      { key: 'step', label: 'Step', kind: 'number', min: 0.0001, step: 0.1 },
      { key: 'suffix', label: 'Suffix', kind: 'text' },
      iconField('icon', 'Icon'),
    ],
  },
  search: {
    type: 'search', name: 'Search Bar', group: 'Inputs', icon: 'search',
    hint: 'Full-width search field with magnifier icon and clear button.',
    defaults: { placeholder: 'Search the library...', default: '' },
    schema: [
      { key: 'placeholder', label: 'Placeholder', kind: 'text' },
      { key: 'default', label: 'Default value', kind: 'text' },
    ],
  },
  rating: {
    type: 'rating', name: 'Star Rating', group: 'Inputs', icon: 'star',
    hint: 'Clickable stars — returns the chosen rating as a number.',
    defaults: { label: 'Rate this layout', max: 5, default: 4, icon: '' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'max', label: 'Number of stars', kind: 'range', min: 2, max: 10, step: 1 },
      { key: 'default', label: 'Default rating', kind: 'number', min: 0, max: 10, step: 1 },
      iconField('icon', 'Icon'),
    ],
  },
  keyvalue: {
    type: 'keyvalue', name: 'Key Value Rows', group: 'Display', icon: 'list',
    hint: 'Compact label / value list for stats and details.',
    defaults: { title: '', rows: 'Region | Frankfurt\nMembers | 128\nUptime | 99.9%' },
    schema: [
      { key: 'title', label: 'Title (optional)', kind: 'text' },
      { key: 'rows', label: 'Rows — one per line, "Label | Value"', kind: 'textarea' },
    ],
  },
  table: {
    type: 'table', name: 'Table', group: 'Display', icon: 'grid',
    hint: 'Simple data table with header row and optional striping.',
    defaults: { title: 'Leaderboard', headers: 'Player | Score | Win rate', rows: 'Nova | 4,210 | 62%\nRift | 3,875 | 58%\nKite | 3,120 | 51%', striped: true },
    schema: [
      { key: 'title', label: 'Title (optional)', kind: 'text' },
      { key: 'headers', label: 'Headers — pipe separated', kind: 'text' },
      { key: 'rows', label: 'Rows — one per line, cells separated by |', kind: 'textarea' },
      { key: 'striped', label: 'Striped rows', kind: 'bool' },
    ],
  },
  codeblock: {
    type: 'codeblock', name: 'Code Block', group: 'Display', icon: 'code',
    hint: 'Monospace snippet with language tag and copy button.',
    defaults: { title: 'config.lua', lang: 'lua', code: 'local config = {\n    theme = "aurora",\n    animations = true,\n    scale = 1,\n}\nreturn config', copy: true },
    schema: [
      { key: 'title', label: 'File title', kind: 'text' },
      { key: 'lang', label: 'Language tag', kind: 'text' },
      { key: 'code', label: 'Code', kind: 'textarea' },
      { key: 'copy', label: 'Show copy button', kind: 'bool' },
    ],
  },
  console: {
    type: 'console', name: 'Console Log', group: 'Display', icon: 'terminal',
    hint: 'Terminal-style log window — [info], [ok], [warn], [error] lines get colours.',
    defaults: { title: 'Console', lines: '[info] Interface loaded\n[ok] Configuration applied\n[warn] API key missing\n[error] Connection timed out', height: 120 },
    schema: [
      { key: 'title', label: 'Title', kind: 'text' },
      { key: 'lines', label: 'Log lines (one per line)', kind: 'textarea' },
      { key: 'height', label: 'Height (px)', kind: 'range', min: 70, max: 260, step: 2 },
    ],
  },
  spinner: {
    type: 'spinner', name: 'Loading Spinner', group: 'Display', icon: 'loader',
    hint: 'Shown while work is in progress — the runtime keeps it spinning.',
    defaults: { label: 'Loading modules...', size: 20, tone: 'accent' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'size', label: 'Ring size (px)', kind: 'range', min: 12, max: 40, step: 1 },
      { key: 'tone', label: 'Tone', kind: 'select', options: [['accent', 'Accent'], ['success', 'Success'], ['warning', 'Warning'], ['danger', 'Danger']] },
    ],
  },
  promo: {
    type: 'promo', name: 'Promo Card', group: 'Display', icon: 'megaphone',
    hint: 'Highlighted card with tag, copy and a call-to-action button.',
    defaults: { title: 'Invite your friends', text: 'Share your layout code and earn rewards in the community server.', tag: 'LIMITED', button: 'Open invite link', tone: 'accent', icon: 'sparkles' },
    schema: [
      { key: 'title', label: 'Title', kind: 'text' },
      { key: 'text', label: 'Body', kind: 'textarea' },
      { key: 'tag', label: 'Tag', kind: 'text' },
      { key: 'button', label: 'Button label', kind: 'text' },
      { key: 'tone', label: 'Tone', kind: 'select', options: [['accent', 'Accent'], ['success', 'Success'], ['warning', 'Warning'], ['danger', 'Danger']] },
      iconField('icon', 'Icon'),
    ],
  },
  chart: {
    type: 'chart', name: 'Bar Chart', group: 'Display', icon: 'chart',
    hint: 'Compact bar chart for dashboards — comma-separated values.',
    defaults: { label: 'Weekly sessions', values: '12, 18, 9, 24, 16, 21, 14', suffix: '', height: 82, tone: 'accent', icon: 'chart' },
    schema: [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'values', label: 'Values (comma separated)', kind: 'text' },
      { key: 'suffix', label: 'Value suffix', kind: 'text' },
      { key: 'height', label: 'Bar area height (px)', kind: 'range', min: 40, max: 200, step: 2 },
      { key: 'tone', label: 'Tone', kind: 'select', options: [['accent', 'Accent'], ['success', 'Success'], ['warning', 'Warning'], ['danger', 'Danger']] },
      iconField('icon', 'Icon'),
    ],
  },
};

export const COMPONENT_LIST = Object.values(COMPONENTS);

export function defaultProps(type) {
  return JSON.parse(JSON.stringify(COMPONENTS[type]?.defaults || {}));
}

export function defaultStyle() {
  return { ...DEFAULT_STYLE };
}

export function elementHeight(el, width = 380) {
  const p = el.props;
  switch (el.type) {
    case 'section': return p.subtitle ? 50 : 34;
    case 'divider': return p.label ? 24 : 14;
    case 'label': return 26;
    case 'paragraph': return 30 + Math.max(1, Math.ceil((p.text || '').length / Math.max(18, (width - 28) / 6.2))) * 17;
    case 'callout': return 62 + Math.max(0, Math.ceil((p.text || '').length / Math.max(18, (width - 80) / 6.2)) - 1) * 16;
    case 'badge': return 26;
    case 'image': return (Number(p.height) || 120) + (p.caption ? 22 : 0);
    case 'stat': return 80;
    case 'profile': return p.layout === 'compact' ? 46 : p.layout === 'row' ? 68 : 96;
    case 'progress': return 60;
    case 'button': return p.desc ? 52 : 42;
    case 'toggle': return 58;
    case 'slider': return 64;
    case 'dropdown': return 56;
    case 'keybind': return 48;
    case 'input': return 56;
    case 'textarea': return 46 + (Number(p.lines) || 3) * 18;
    case 'colorpicker': return 52;
    case 'spacer': return Math.max(4, Number(p.height) || 24);
    case 'checkbox': return 52;
    case 'radiogroup': {
      const n = (p.options || []).length || 1;
      return (p.label ? 34 : 14) + (p.inline ? 30 : n * 28) + 10;
    }
    case 'segmented': return 56;
    case 'multiselect': return 58;
    case 'tags': return (p.label ? 32 : 12) + 34 + 8;
    case 'stepper': return 52;
    case 'search': return 52;
    case 'rating': return 52;
    case 'keyvalue': return (p.title ? 28 : 0) + Math.max(1, String(p.rows || '').split('\n').length) * 26 + 16;
    case 'table': {
      const rows = String(p.rows || '').split('\n').filter((x) => x.trim()).length;
      return 16 + (p.title ? 24 : 0) + 28 + Math.max(1, rows) * 26 + 8;
    }
    case 'codeblock': return 44 + Math.min(16, String(p.code || '').split('\n').length) * 17 + 12;
    case 'console': return (Number(p.height) || 120) + 12;
    case 'spinner': return 52;
    case 'promo': return 118;
    case 'chart': return (Number(p.height) || 82) + 46;
    default: return 48;
  }
}

export function elementLabel(el) {
  const p = el.props || {};
  return p.label || p.title || p.text || p.name || p.caption || (el.type === 'image' ? 'Image' : el.type === 'divider' ? 'Divider' : COMPONENTS[el.type]?.name || el.type);
}
