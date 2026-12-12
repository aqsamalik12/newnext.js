import fs from 'fs';
import path from 'path';

const root = path.resolve('src');

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const colorMap = {
  cca04b: 'brand-gold',
  c5a880: 'brand-gold',
  d4af37: 'brand-gold-metallic',
  e2d5c3: 'brand-gold-light',
  a68a62: 'brand-gold-dark',
  '070c15': 'brand-dark',
  '070b12': 'brand-dark',
  '05080e': 'brand-dark',
  '0a101d': 'brand-navy',
  '0c1322': 'brand-navy',
  '111a2e': 'brand-medium',
  '1e293b': 'brand-light',
  '334155': 'brand-steel',
  '64748b': 'brand-steel-light',
};
const colorNames = Object.keys(colorMap).join('|');
const classRegex = new RegExp(
  String.raw`\b(bg|text|border|from|via|to|ring|ring-offset|fill|stroke|divide|placeholder|outline|decoration|caret|accent|shadow)-\[#(${colorNames})\](?:\/(\d+))?`,
  'gi'
);

let changed = 0;
for (const file of walk(root)) {
  if (!file.endsWith('.tsx') && !file.endsWith('.ts')) continue;
  let src = fs.readFileSync(file, 'utf8');
  const before = src;

  if (file.endsWith('.tsx') && !src.startsWith("'use client'")) {
    src = "'use client';\n" + src;
  }

  src = src.replace(/from ['"]react-router-dom['"]/g, "from '@/lib/router'");
  src = src.replace(/import\.meta\.env\.VITE_([A-Z0-9_]+)/g, (_, key) => `process.env.NEXT_PUBLIC_${key}`);
  src = src.replace(classRegex, (match, prefix, hex, opacity) => {
    const brand = colorMap[hex.toLowerCase()];
    return `${prefix}-${brand}${opacity ? `/${opacity}` : ''}`;
  });

  if (src !== before) {
    fs.writeFileSync(file, src, 'utf8');
    changed++;
  }
}
console.log(`Transformed ${changed} files`);
