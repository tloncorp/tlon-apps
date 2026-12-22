#!/usr/bin/env node
// Writes ios/MessageIconShapes.swift and Android's MessageIconFiles.kt from the
// app's SVG icons, so native rows draw the icons bot cards name exactly as the
// Icon component does, and the service logos McpProviderLogo bundles, in their
// own colours.
// Run from this module's folder: node scripts/generate-icon-shapes.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const iconsDir = join(here, '../../../../../packages/ui/src/assets/icons');
const logosDir = join(here, '../../../../../packages/app/ui/assets/mcp-logos');
const output = join(here, '../ios/MessageIconShapes.swift');
const androidOutput = join(
  here,
  '../android/src/main/java/io/tlon/messagelist/MessageIconFiles.kt'
);

// McpProviderLogo's svgLogos, by provider id.
const LOGOS = [
  'arena',
  'atlassian',
  'github',
  'linear',
  'notion',
  'posthog',
  'ref',
  'sentry',
];

// The icons bot cards can name (a2ui.ts textIconSchema and choiceIconSchema),
// and those card parts draw themselves.
const ICONS = [
  'Add',
  'AddPerson',
  'Channel',
  'ChannelGalleries',
  'ChannelMultiDM',
  'ChannelNotebooks',
  'ChannelTalk',
  'Checkmark',
  'ChevronRight',
  'Clock',
  'Face',
  'InfoCircle',
  'Link',
  'Lock',
  'Mail',
  'Search',
  'ThumbsDown',
  'ThumbsUp',
];

// The icons rows draw themselves. MessageIcon draws these by hand on iOS;
// Android renders their SVGs.
const ANDROID_ROW_ICONS = [
  'ArrowRef',
  'Bulletin',
  'ChannelNote',
  'Discover',
  'Folder',
  'Placeholder',
  'Play',
  'Redo',
  'Stop',
  'Wave',
];

const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const num = (tag, name, fallback = 0) => Number(attr(tag, name) ?? fallback);
const painted = (value) => value !== undefined && value !== 'none';

// Path data rewritten as absolute M, L, C and Z only, which is all the
// native path reader (SigilSVG.addPathData) takes: relative commands made
// absolute, H and V as lines, quadratics and arcs as cubic curves.
function normalizePath(data) {
  const tokens =
    data.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const out = [];
  let index = 0;
  let command = '';
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  // The last control point, for S and T's reflections.
  let controlX = 0;
  let controlY = 0;
  let previous = '';
  const number = () => Number(tokens[index++]);
  const round = (value) => +value.toFixed(4);
  const cubic = (x1, y1, x2, y2, x3, y3) => {
    out.push(`C${[x1, y1, x2, y2, x3, y3].map(round).join(' ')}`);
  };
  while (index < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[index])) {
      command = tokens[index++];
    }
    const relative = command === command.toLowerCase();
    const ox = relative ? x : 0;
    const oy = relative ? y : 0;
    switch (command.toUpperCase()) {
      case 'M': {
        x = ox + number();
        y = oy + number();
        startX = x;
        startY = y;
        out.push(`M${round(x)} ${round(y)}`);
        // Pairs after a moveto are linetos.
        command = relative ? 'l' : 'L';
        previous = 'M';
        continue;
      }
      case 'L':
        x = ox + number();
        y = oy + number();
        out.push(`L${round(x)} ${round(y)}`);
        break;
      case 'H':
        x = ox + number();
        out.push(`L${round(x)} ${round(y)}`);
        break;
      case 'V':
        y = oy + number();
        out.push(`L${round(x)} ${round(y)}`);
        break;
      case 'C': {
        const x1 = ox + number();
        const y1 = oy + number();
        const x2 = ox + number();
        const y2 = oy + number();
        const x3 = ox + number();
        const y3 = oy + number();
        cubic(x1, y1, x2, y2, x3, y3);
        controlX = x2;
        controlY = y2;
        x = x3;
        y = y3;
        previous = 'C';
        continue;
      }
      case 'S': {
        const x1 = previous === 'C' ? 2 * x - controlX : x;
        const y1 = previous === 'C' ? 2 * y - controlY : y;
        const x2 = ox + number();
        const y2 = oy + number();
        const x3 = ox + number();
        const y3 = oy + number();
        cubic(x1, y1, x2, y2, x3, y3);
        controlX = x2;
        controlY = y2;
        x = x3;
        y = y3;
        previous = 'C';
        continue;
      }
      case 'Q':
      case 'T': {
        let qx;
        let qy;
        if (command.toUpperCase() === 'Q') {
          qx = ox + number();
          qy = oy + number();
        } else {
          qx = previous === 'Q' ? 2 * x - controlX : x;
          qy = previous === 'Q' ? 2 * y - controlY : y;
        }
        const x3 = ox + number();
        const y3 = oy + number();
        cubic(
          x + (2 / 3) * (qx - x),
          y + (2 / 3) * (qy - y),
          x3 + (2 / 3) * (qx - x3),
          y3 + (2 / 3) * (qy - y3),
          x3,
          y3
        );
        controlX = qx;
        controlY = qy;
        x = x3;
        y = y3;
        previous = 'Q';
        continue;
      }
      case 'A': {
        const rx = number();
        const ry = number();
        const rotation = number();
        const large = number();
        const sweep = number();
        const x3 = ox + number();
        const y3 = oy + number();
        arc(x, y, rx, ry, rotation, large, sweep, x3, y3).forEach((segment) =>
          cubic(...segment)
        );
        x = x3;
        y = y3;
        break;
      }
      case 'Z':
        out.push('Z');
        x = startX;
        y = startY;
        break;
      default:
        throw new Error(`unsupported path command ${command}`);
    }
    previous = command.toUpperCase();
  }
  return out.join('');
}

// An SVG arc (endpoint form) as cubic curves, a quarter turn or less each
// (SVG 1.1 implementation notes, F.6.5 and F.6.6).
function arc(x1, y1, rx, ry, rotation, large, sweep, x2, y2) {
  if (rx === 0 || ry === 0) return [[x1, y1, x2, y2, x2, y2]];
  const phi = (rotation * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const px = cos * dx + sin * dy;
  const py = -sin * dx + cos * dy;
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const lambda = (px * px) / (rx * rx) + (py * py) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const sign = large === sweep ? -1 : 1;
  const numerator = rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px;
  const denominator = rx * rx * py * py + ry * ry * px * px;
  const factor = sign * Math.sqrt(Math.max(0, numerator / denominator));
  const cxp = (factor * rx * py) / ry;
  const cyp = (-factor * ry * px) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angle = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const length = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const value = Math.acos(Math.max(-1, Math.min(1, dot / length)));
    return ux * vy - uy * vx < 0 ? -value : value;
  };
  const theta = angle(1, 0, (px - cxp) / rx, (py - cyp) / ry);
  let delta = angle(
    (px - cxp) / rx,
    (py - cyp) / ry,
    (-px - cxp) / rx,
    (-py - cyp) / ry
  );
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const count = Math.ceil(Math.abs(delta) / (Math.PI / 2));
  const step = delta / count;
  const k = (4 / 3) * Math.tan(step / 4);
  const point = (t) => [
    cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
    cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos,
  ];
  const tangent = (t) => [
    -rx * Math.sin(t) * cos - ry * Math.cos(t) * sin,
    -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos,
  ];
  const segments = [];
  for (let i = 0; i < count; i++) {
    const t1 = theta + i * step;
    const t2 = t1 + step;
    const [ax, ay] = point(t1);
    const [bx, by] = point(t2);
    const [tx1, ty1] = tangent(t1);
    const [tx2, ty2] = tangent(t2);
    segments.push([
      ax + k * tx1,
      ay + k * ty1,
      bx - k * tx2,
      by - k * ty2,
      bx,
      by,
    ]);
  }
  return segments;
}

// "#abc" or "#aabbcc" as an sRGB CGColor, as the SVG means it.
function cgColor(hex) {
  let value = hex.replace('#', '');
  if (value.length === 3) {
    value = [...value].map((digit) => digit + digit).join('');
  }
  const channel = (index) =>
    +(parseInt(value.slice(index, index + 2), 16) / 255).toFixed(4);
  return `CGColor(srgbRed: ${channel(0)}, green: ${channel(2)}, blue: ${channel(4)}, alpha: 1)`;
}

// A logo's element is filled in its own fill, else the root's, else black
// (SVG's default); none of them strokes.
function logoPaint(tag, rootFill) {
  const fill = attr(tag, 'fill') ?? rootFill ?? '#000';
  return [
    `fill: ${painted(fill)}`,
    `evenOdd: ${attr(tag, 'fill-rule') === 'evenodd'}`,
    'stroke: false',
    'strokeWidth: 1',
    'cap: .butt',
    'join: .miter',
    ...(painted(fill) ? [`color: ${cgColor(fill)}`] : []),
  ].join(', ');
}

function paint(tag) {
  const strokeWidth = attr(tag, 'stroke-width');
  return [
    `fill: ${painted(attr(tag, 'fill'))}`,
    `evenOdd: ${attr(tag, 'fill-rule') === 'evenodd'}`,
    `stroke: ${painted(attr(tag, 'stroke'))}`,
    `strokeWidth: ${strokeWidth ?? 1}`,
    `cap: .${{ round: 'round', square: 'square' }[attr(tag, 'stroke-linecap')] ?? 'butt'}`,
    `join: .${{ round: 'round', bevel: 'bevel' }[attr(tag, 'stroke-linejoin')] ?? 'miter'}`,
  ].join(', ');
}

function shapes(svg, logo = false) {
  const rootFill = attr(svg.match(/<svg[^>]*>/)[0], 'fill');
  // Clip paths and masks only cut away nothing these icons draw.
  const body = svg
    .replace(/<defs>[\s\S]*?<\/defs>/g, '')
    .replace(/<mask[\s\S]*?<\/mask>/g, '');
  const result = [];
  for (const tag of body.match(/<(path|circle|rect|line)\b[^>]*>/g) ?? []) {
    const style = `MessageIconPaint(${logo ? logoPaint(tag, rootFill === 'none' ? undefined : rootFill) : paint(tag)})`;
    if (tag.startsWith('<path')) {
      const data = logo ? normalizePath(attr(tag, 'd')) : attr(tag, 'd');
      const path = `.path("${data}", ${style})`;
      const translate = attr(tag, 'transform')?.match(
        /^translate\(\s*([-\d.]+)[\s,]+([-\d.]+)\s*\)$/
      );
      result.push(
        translate
          ? `.translated(dx: ${translate[1]}, dy: ${translate[2]}, ${path})`
          : path
      );
    } else if (tag.startsWith('<circle')) {
      result.push(
        `.circle(cx: ${num(tag, 'cx')}, cy: ${num(tag, 'cy')}, r: ${num(tag, 'r')}, ${style})`
      );
    } else if (tag.startsWith('<rect')) {
      result.push(
        `.rect(x: ${num(tag, 'x')}, y: ${num(tag, 'y')}, width: ${num(tag, 'width')}, height: ${num(tag, 'height')}, radius: ${num(tag, 'rx')}, ${style})`
      );
    } else {
      result.push(
        `.path("M${num(tag, 'x1')} ${num(tag, 'y1')}L${num(tag, 'x2')} ${num(tag, 'y2')}", ${style})`
      );
    }
  }
  return result;
}

function drawing(name, svg, logo) {
  const viewBox = attr(svg.match(/<svg[^>]*>/)[0], 'viewBox')
    .split(/\s+/)
    .map(Number);
  const list = shapes(svg, logo)
    .map((shape) => `            ${shape},`)
    .join('\n');
  const height = viewBox[3] === viewBox[2] ? '' : `, height: ${viewBox[3]}`;
  return `        "${name}": MessageIconDrawing(size: ${viewBox[2]}${height}, shapes: [\n${list}\n        ]),`;
}

const entries = ICONS.map((name) =>
  drawing(name, readFileSync(join(iconsDir, `${name}.svg`), 'utf8'), false)
);
const logos = LOGOS.map((name) =>
  drawing(name, readFileSync(join(logosDir, `${name}.svg`), 'utf8'), true)
);

writeFileSync(
  output,
  `// Generated by scripts/generate-icon-shapes.mjs from packages/ui/src/assets/icons.
// Do not edit by hand; run the script again when an icon changes.

import CoreGraphics

enum MessageIconShapes {
    static let all: [String: MessageIconDrawing] = [
${entries.join('\n')}
    ]

    /// McpProviderLogo's bundled logos, by provider id.
    static let logos: [String: MessageIconDrawing] = [
${logos.join('\n')}
    ]
}
`
);
console.log(
  `wrote ${ICONS.length} icons and ${LOGOS.length} logos to ${output}`
);

// Android renders the files themselves, with AndroidSVG. It can't read the
// colours some exports repeat in a style attribute.
const kotlinFile = (key, dir, name) => {
  const svg = readFileSync(join(dir, `${name}.svg`), 'utf8')
    .replace(/\sstyle="[^"]*"/g, '')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
  return `    ${JSON.stringify(key)} to\n      ${JSON.stringify(svg).replaceAll('$', '\\$')}`;
};
const kotlinFiles = [
  ...[...ICONS, ...ANDROID_ROW_ICONS]
    .sort()
    .map((name) => kotlinFile(name, iconsDir, name)),
  ...LOGOS.map((name) => kotlinFile(`logo:${name}`, logosDir, name)),
];
writeFileSync(
  androidOutput,
  `package io.tlon.messagelist

// Generated by scripts/generate-icon-shapes.mjs from packages/ui/src/assets/icons.
// Do not edit by hand; run the script again when an icon changes.

/** The icons rows draw, by name, and McpProviderLogo's logos, by "logo:<provider>". */
internal val messageIconFiles: Map<String, String> =
  mapOf(
${kotlinFiles.join(',\n')}
  )
`
);
console.log(`wrote ${kotlinFiles.length} SVGs to ${androidOutput}`);
