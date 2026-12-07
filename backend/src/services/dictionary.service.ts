import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(__dirname, '../../data');
export const MIN_LEN = 3;
export const MAX_LEN = 6;

function loadList(file: string): string[] {
  return fs.readFileSync(path.join(DATA_DIR, file), 'utf8').split('\n').map((w) => w.trim().toLowerCase()).filter((w) => /^[a-z]+$/.test(w));
}

class Dictionary {
  private words = new Set<string>();
  private common = new Map<number, string[]>();
  private commonSet = new Set<string>();
  private buckets = new Map<string, string[]>(); // "c_t" -> words matching
  loaded = false;

  load() {
    if (this.loaded) return;
    for (const w of loadList('dictionary.txt')) {
      if (w.length >= MIN_LEN && w.length <= MAX_LEN) this.words.add(w);
    }
    for (const w of this.words) {
      for (let i = 0; i < w.length; i++) {
        const key = w.slice(0, i) + '_' + w.slice(i + 1);
        const arr = this.buckets.get(key);
        if (arr) arr.push(w); else this.buckets.set(key, [w]);
      }
    }
    for (const w of loadList('common.txt')) {
      if (!this.words.has(w)) continue;
      const arr = this.common.get(w.length) ?? [];
      arr.push(w);
      this.common.set(w.length, arr);
      this.commonSet.add(w);
    }
    this.loaded = true;
  }

  has(word: string): boolean { return this.words.has(word); }
  size(): number { return this.words.size; }
  isCommon(word: string): boolean { return this.commonSet.has(word); }
  commonWords(len: number): string[] { return this.common.get(len) ?? []; }

  neighbors(word: string): string[] {
    const out: string[] = [];
    for (let i = 0; i < word.length; i++) {
      const bucket = this.buckets.get(word.slice(0, i) + '_' + word.slice(i + 1));
      if (!bucket) continue;
      for (const w of bucket) if (w !== word) out.push(w);
    }
    return out;
  }

  /** BFS distances from `start`; optionally stop expanding past maxDepth. */
  distancesFrom(start: string, maxDepth = Infinity, allow?: (w: string) => boolean): { dist: Map<string, number>; parent: Map<string, string> } {
    const dist = new Map<string, number>([[start, 0]]);
    const parent = new Map<string, string>();
    let frontier = [start];
    let depth = 0;
    while (frontier.length && depth < maxDepth) {
      depth++;
      const next: string[] = [];
      for (const w of frontier) {
        for (const n of this.neighbors(w)) {
          if (dist.has(n) || (allow && !allow(n))) continue;
          dist.set(n, depth);
          parent.set(n, w);
          next.push(n);
        }
      }
      frontier = next;
    }
    return { dist, parent };
  }

  /** Shortest ladder start -> target (inclusive), or null if unreachable. */
  shortestPath(start: string, target: string): string[] | null {
    if (!this.has(start) || !this.has(target) || start.length !== target.length) return null;
    if (start === target) return [start];
    const { dist, parent } = this.distancesFrom(start);
    if (!dist.has(target)) return null;
    const path = [target];
    while (path[0] !== start) path.unshift(parent.get(path[0])!);
    return path;
  }
}

export const dictionary = new Dictionary();
