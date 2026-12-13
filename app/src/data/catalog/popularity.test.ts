import { describe, expect, it } from 'vitest';
import { CATALOG, buildSearch } from './index';
import type { CatalogService } from './types';
import { POPULARITY, popularityRank } from './popularity';

const fake = (id: string, name: string): CatalogService => ({
  ...CATALOG[0],
  id,
  name,
  aliases: [],
});

describe('POPULARITY', () => {
  const catalogIds = new Set(CATALOG.map((s) => s.id));

  it('only lists ids that exist in the catalog', () => {
    expect(POPULARITY.filter((id) => !catalogIds.has(id))).toEqual([]);
  });

  it('has no duplicates', () => {
    const dupes = POPULARITY.filter((id, i) => POPULARITY.indexOf(id) !== i);
    expect(dupes).toEqual([]);
  });

  it('ranks every catalog id', () => {
    const ranked = new Set(POPULARITY);
    expect(CATALOG.filter((s) => !ranked.has(s.id)).map((s) => s.id)).toEqual([]);
  });

  it('gives unknown ids an infinite rank', () => {
    expect(popularityRank('does-not-exist')).toBe(Number.POSITIVE_INFINITY);
    expect(popularityRank(POPULARITY[3])).toBe(3);
  });
});

describe('buildSearch ordering', () => {
  it('lists the first ranked services for an empty query', () => {
    const ids = buildSearch(CATALOG)
      .search('', 5)
      .map((s) => s.id);
    expect(ids).toEqual(POPULARITY.slice(0, 5));
  });

  it('puts unknown ids after ranked ones, A to Z among themselves', () => {
    const list = [fake('zz', 'Zeta'), fake('aa', 'Alpha'), CATALOG[0], fake('mm', 'Mid')];
    const names = buildSearch(list)
      .search('')
      .map((s) => s.name);
    expect(names).toEqual([CATALOG[0].name, 'Alpha', 'Mid', 'Zeta']);
  });

  it('orders same-score matches by popularity', () => {
    const list = [fake('a', 'Foo Zed'), fake('b', 'Foo Alpha')];
    const [first] = POPULARITY;
    const popular = { ...list[0], id: first };
    const out = buildSearch([list[1], popular]).search('foo');
    expect(out.map((s) => s.id)).toEqual([first, 'b']);
  });

  it('keeps match quality above popularity', () => {
    const [first] = POPULARITY;
    const substringOnly = { ...fake(first, 'Megafoo'), aliases: [] };
    const prefix = fake('unranked', 'Foobar');
    const out = buildSearch([substringOnly, prefix]).search('foo');
    expect(out.map((s) => s.id)).toEqual(['unranked', first]);
  });

  it('still returns Netflix first for "net"', () => {
    expect(buildSearch(CATALOG).search('net')[0].id).toBe('netflix');
  });
});
