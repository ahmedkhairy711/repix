import { describe, expect, it } from 'vitest';
import cssSource from './globals.css?raw';

function extractBlock(source: string, selectorPattern: RegExp): Record<string, string> {
  const match = selectorPattern.exec(source);
  if (!match?.[1]) {
    throw new Error(`Could not find CSS block matching ${selectorPattern.source}`);
  }
  const vars: Record<string, string> = {};
  const varPattern = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const entry of match[1].matchAll(varPattern)) {
    const name = entry[1]?.trim();
    const value = entry[2]?.trim();
    if (name && value) {
      vars[name] = value;
    }
  }
  return vars;
}

const themeVars = extractBlock(cssSource, /@theme\s*\{([\s\S]*?)\n\}/);
const lightVars = extractBlock(cssSource, /:root\s*\{([\s\S]*?)\n\}/);
const darkVars = extractBlock(cssSource, /\.dark\s*\{([\s\S]*?)\n\}/);

function resolveHex(token: string, modeVars: Record<string, string>, depth = 0): string {
  if (depth > 8) {
    throw new Error(`Circular CSS variable reference for ${token}`);
  }
  const raw = modeVars[token] ?? themeVars[token];
  if (!raw) {
    throw new Error(`Missing CSS token ${token}`);
  }
  if (/^#[0-9a-f]{6}$/i.test(raw)) {
    return raw.toLowerCase();
  }
  const refMatch = /^var\((--[a-z0-9-]+)\)$/i.exec(raw);
  if (refMatch?.[1]) {
    return resolveHex(refMatch[1], modeVars, depth + 1);
  }
  throw new Error(`Unsupported color value for ${token}: ${raw}`);
}

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const normalized = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Repix WCAG 2.1 AA design token contrast audit', () => {
  it('meets WCAG 2.1 AA (>= 4.5:1) for all Light mode text & status pairs and >= 3.0:1 for input borders', () => {
    const textPairs: Array<[string, string, number]> = [
      ['--foreground', '--background', 4.5],
      ['--foreground', '--card', 4.5],
      ['--muted-foreground', '--background', 4.5],
      ['--muted-foreground', '--muted', 4.5],
      ['--muted-foreground', '--card', 4.5],
      ['--primary-foreground', '--primary', 4.5],
      ['--primary', '--card', 4.5],
      ['--primary', '--background', 4.5],
      ['--secondary-foreground', '--secondary', 4.5],
      ['--destructive-foreground', '--destructive', 4.5],
      ['--success', '--card', 4.5],
      ['--success', '--background', 4.5],
      ['--warning', '--card', 4.5],
      ['--warning', '--background', 4.5],
      ['--error', '--card', 4.5],
      ['--error', '--background', 4.5],
      ['--info', '--card', 4.5],
      ['--info', '--background', 4.5],
      ['--sidebar-foreground', '--sidebar', 4.5],
      ['--input', '--card', 3.0],
    ];

    for (const [fg, bg, minimum] of textPairs) {
      const ratio = contrastRatio(resolveHex(fg, lightVars), resolveHex(bg, lightVars));
      expect(ratio, `Light ${fg} on ${bg} (${ratio.toFixed(2)}:1)`).toBeGreaterThanOrEqual(minimum);
    }
  });

  it('meets WCAG 2.1 AA (>= 4.5:1) for all Dark mode text & status pairs and >= 3.0:1 for input borders', () => {
    const darkScope = { ...lightVars, ...darkVars };
    const textPairs: Array<[string, string, number]> = [
      ['--foreground', '--background', 4.5],
      ['--foreground', '--card', 4.5],
      ['--muted-foreground', '--background', 4.5],
      ['--muted-foreground', '--card', 4.5],
      ['--primary-foreground', '--primary', 4.5],
      ['--primary', '--card', 4.5],
      ['--secondary-foreground', '--secondary', 4.5],
      ['--destructive-foreground', '--destructive', 4.5],
      ['--success', '--card', 4.5],
      ['--warning', '--card', 4.5],
      ['--error', '--card', 4.5],
      ['--info', '--card', 4.5],
      ['--sidebar-foreground', '--sidebar', 4.5],
      ['--input', '--card', 3.0],
    ];

    for (const [fg, bg, minimum] of textPairs) {
      const ratio = contrastRatio(resolveHex(fg, darkScope), resolveHex(bg, darkScope));
      expect(ratio, `Dark ${fg} on ${bg} (${ratio.toFixed(2)}:1)`).toBeGreaterThanOrEqual(minimum);
    }
  });
});
