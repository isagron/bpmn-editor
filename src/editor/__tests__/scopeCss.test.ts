import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { scopeCss } from '../../../build-tools/scopeCss';

const selectors = (css: string) => {
  const found: string[] = [];
  postcss.parse(scopeCss(css)).walkRules((rule) => void found.push(...rule.selectors));
  return found;
};

describe('scopeCss', () => {
  it('confines every selector to the editor root', () => {
    const result = selectors(
      '@layer theme{:root,:host{--a:1}}@layer base{*,:before,button{margin:0}}' +
        '@layer utilities{.flex{display:flex}}.bpmn-editor.dark .x{color:red}',
    );
    expect(result).toHaveLength(8);
    for (const selector of result) expect(selector.startsWith('.bpmn-editor')).toBe(true);
    expect(result[7]).toMatch(/\.dark \.x$/);
  });

  it('keeps the layer order through specificity', () => {
    const css = scopeCss(
      '.flow{margin:0}@layer utilities{.m{margin:1px}}@supports (a:b){@layer properties{*{--a:0}}}',
    );
    expect(css).not.toContain('@layer');
    const boosts: number[] = [];
    postcss.parse(css).walkRules((rule) => void boosts.push(rule.selectors[0].split(':not(').length - 1));
    expect(boosts).toHaveLength(3);
    expect(boosts[0]).toBeLessThan(boosts[1]);
    expect(boosts[1]).toBeLessThan(boosts[2]);
  });

  it('leaves keyframes alone', () => {
    expect(scopeCss('@keyframes spin{to{opacity:0}}')).toBe('@keyframes spin{to{opacity:0}}');
  });
});
