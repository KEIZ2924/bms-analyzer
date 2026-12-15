"""Rebuild VIBRO only. Pipe a private JSON map of MD5 to chart path on stdin.
Run from the repo root with Python 3.10+ and Node 18+. Dry run unless --write.
"""
import argparse
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

JS = """
import { parseV41 } from './src/v41Parser.js';
import { vibroShare } from './src/v41Features.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const shares = {};
for (const [hash, file, count] of JSON.parse(readFileSync(0, 'utf8'))) {
    const bytes = readFileSync(file);
    if (createHash('md5').update(bytes).digest('hex') !== hash) throw Error('Wrong digest ' + hash);
    const { notes } = parseV41(bytes, basename(file));
    if (notes.length !== count) throw Error('Wrong note count ' + hash);
    shares[hash] = vibroShare(notes);
}
console.log(JSON.stringify(shares));
"""


def measure(batch):
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', JS], input=json.dumps(batch).encode()))


def update(charts, shares):
    for chart in charts:
        fraction = shares[chart['h']]
        chart['f'] = (chart['f'] & ~8) | (8 if fraction >= 0.12 else 0)
        if fraction:
            chart['vb'] = round(fraction * 100, 4)
        else:
            chart.pop('vb', None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    catalog = Path('data/charts.json')
    data = json.loads(catalog.read_bytes())
    charts = data['charts']
    paths = json.load(sys.stdin.buffer)
    jobs = [(c['h'], paths[c['h']], c['n']) for c in charts]
    with ThreadPoolExecutor(4) as pool:
        parts = pool.map(measure, [jobs[i::4] for i in range(4)])
        shares = {h: v for part in parts for h, v in part.items()}
    old = {c['h'] for c in charts if c['f'] & 8}
    update(charts, shares)
    new = {c['h'] for c in charts if c['f'] & 8}
    print(f'{len(charts)} charts, {len(old)} -> {len(new)} VIBRO, +{len(new-old)} -{len(old-new)}')
    if args.write:
        catalog.write_bytes(json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode())


if __name__ == '__main__':
    main()
