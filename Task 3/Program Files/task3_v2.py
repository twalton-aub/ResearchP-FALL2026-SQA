import argparse
import csv
import json
import subprocess
import tempfile
import time
from pathlib import Path

base = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--all', action='store_true')
parser.add_argument('--reset', action='store_true')
args = parser.parse_args()
repositories = [line[2:].strip() for line in (base.parent / 'RUNNABLE.md').read_text().splitlines() if line.startswith('- ')]
if not args.all:
    repositories = repositories[:3]
results = base / 'task3_results_v2.csv'
skipped = base / 'task3_skipped_v2.csv'
# JSONL is the authoritative checkpoint; CSVs are regenerated from it.
checkpoint = base / 'task3_checkpoint_v2.jsonl'
if args.reset:
    checkpoint.unlink(missing_ok=True)
done = {}
if checkpoint.exists():
    for line in checkpoint.read_text().splitlines():
        try:
            data = json.loads(line)
            path = data['rows'][0][0] if 'rows' in data else data['skip'][0]
            done[path] = data
        except (ValueError, KeyError, IndexError):
            continue

def save_csv():
    with results.open('w', newline='') as rf, skipped.open('w', newline='') as sf:
        rw, sw = csv.writer(rf), csv.writer(sf)
        rw.writerow(['FilePath','TestCaseName','FunctionName','Status','ExpectedValue','ProvidedValue','ErrorMessage','FailureCategory','InputParamater'])
        sw.writerow(['FilePath','FunctionName','Reason'])
        for data in done.values():
            if 'rows' in data: rw.writerows(data['rows'])
            else: sw.writerow(data['skip'])

def run_batch(files):
    with tempfile.TemporaryDirectory() as tmp:
        manifest = Path(tmp) / 'files.json'
        manifest.write_text(json.dumps(files))
        try:
            p = subprocess.run([str(base / 'node_modules/.bin/tsx'), str(base / 'functionTester_v2.ts'), '--batch', str(manifest)], cwd=base, capture_output=True, text=True, timeout=120, check=True)
            records = [json.loads(line) for line in p.stdout.splitlines() if line.strip()]
            if len(records) != len(files): raise ValueError('Unexpected batch output count')
            return records
        except (subprocess.SubprocessError, OSError, ValueError) as e:
            if len(files)>1:
                mid=len(files)//2
                return run_batch(files[:mid])+run_batch(files[mid:])
            return [{'skip':[files[0],'NA','Batch execution error: '+str(e).split('\n')[0]]}]

start=time.monotonic()
with checkpoint.open('a') as log:
    try:
        for repo in repositories:
            root=base.parent / 'dataset' / repo
            listing=subprocess.run(['git','ls-files','-z'],cwd=root,capture_output=True,text=True,check=True)
            files=[str((root/p).resolve()) for p in listing.stdout.split('\0') if p.endswith(('.ts','.tsx','.cts','.mts')) and not p.endswith(('.d.ts','.d.cts','.d.mts')) and 'node_modules' not in Path(p).parts and (root/p).is_file()]
            pending=[p for p in files if p not in done]
            print(f'{repo}: {len(files)} files, {len(pending)} pending',flush=True)
            for i in range(0,len(pending),50):
                for data in run_batch(pending[i:i+50]):
                    path=data['rows'][0][0] if 'rows' in data else data['skip'][0]
                    log.write(json.dumps(data)+'\n');log.flush();done[path]=data
                print(f'  {len(done)} analyzed, {sum("rows" in d for d in done.values())} tested',flush=True)
            save_csv()
    finally:
        save_csv()
print(f'Total time: {time.monotonic()-start:.2f} seconds')
