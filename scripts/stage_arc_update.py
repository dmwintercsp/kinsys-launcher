"""Stage a signed Arc test APK and feed in a checkout of kinsys-updates."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

PACKAGE = 'com.kintolauncher.kinsys.arc'
CERT = 'b9aeb68c31d7e24ff244a25b332d9b98d6f60730993b937d2229a8078b78d1c8'


def run(*args):
    return subprocess.check_output(args, text=True)


def stage(apk, root, notes, chunk):
    badging = run('aapt', 'dump', 'badging', apk)
    match = re.search(r"^package: name='([^']+)' versionCode='(\d+)' versionName='([0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6})'", badging)
    if not match or match[1] != PACKAGE or 'android.permission.REQUEST_INSTALL_PACKAGES' not in badging:
        raise ValueError('Expected the Arc test package with update support')
    certs = re.findall(r'^Signer #\d+ certificate SHA-256 digest: (\w+)$',
                       run('apksigner', 'verify', '--print-certs', apk), re.M)
    if certs != [CERT]:
        raise ValueError('Wrong APK signer')
    code, name = int(match[2]), match[3]
    feed = root / 'arc.json'
    if feed.exists() and code <= json.loads(feed.read_text())['versionCode']:
        raise ValueError('Increment versionCode for every published update')
    if not 0 < apk.stat().st_size <= 96 * 1024**2 or chunk < 0:
        raise ValueError('Invalid file or chunk size')
    data = apk.read_bytes()
    chunk = chunk or len(data)
    parts = (len(data) + chunk - 1) // chunk
    if parts > 128 or not notes.strip() or len(notes.encode('utf-16-le')) > 3600:
        raise ValueError('Use at most 128 parts and 1 to 1800 characters of release notes')
    metadata = dict(package=PACKAGE, versionCode=code, versionName=name, size=len(data),
                    sha256=hashlib.sha256(data).hexdigest(), parts=parts, notes=notes.strip())
    folder = root / 'builds' / name
    folder.mkdir(parents=True, exist_ok=False)
    for i in range(parts):
        suffix = '' if parts == 1 else f'.{i+1:03}'
        (folder / f'KinSys-Arc-{name}.apk{suffix}').write_bytes(data[i*chunk:(i+1)*chunk])
    feed.write_text(json.dumps(metadata, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(feed.read_text())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('notes')
    parser.add_argument('--chunk-bytes', type=int, default=0)
    parser.add_argument('--preview', action='store_true')
    args = parser.parse_args()
    if args.preview:
        PACKAGE = 'com.kintolauncher.kinsys.preview'
        CERT = 'f4629c31964e2bb08478325592126f684761ed1afa648eac052e5146ba4919ad'
        args.checkout = args.checkout / 'preview'
    stage(args.apk, args.checkout, args.notes, args.chunk_bytes)
