"""Split the flight film into the pictures the page scrubs through.

    python render/frames.py <film.mp4> <out dir>        e.g. ... assets/film

One AVIF per film frame, named 0000.avif onwards. Pictures that already exist are kept, so a stopped run carries on.
"""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import BoundedSemaphore

WIDTH, HEIGHT = 1920, 1080
QUALITY = 34   # AV1 crf: lower is sharper and heavier
WORKERS = 4
RAW = ['-f', 'rawvideo', '-pix_fmt', 'yuv420p']
# The film is limited-range BT.709 made from sRGB; say so, or browsers guess and shift the colours
COLOUR = ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1']


def encode(pixels: bytes, target: Path) -> None:
    part = target.with_suffix('.part.avif')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *RAW, '-s', f'{WIDTH}x{HEIGHT}', '-i', '-', '-frames:v', '1',
                    '-c:v', 'libaom-av1', '-usage', 'allintra', '-aom-params', 'tune=iq', '-still-picture', '1',
                    '-crf', str(QUALITY), '-b:v', '0', '-cpu-used', '6', '-pix_fmt', 'yuv420p10le',  # 10 bits: 8 tint the pale walls
                    *COLOUR, str(part)], input=pixels, check=True)
    part.replace(target)


def main(film: str, out: str) -> None:
    folder = Path(out)
    folder.mkdir(parents=True, exist_ok=True)
    size = WIDTH * HEIGHT * 3 // 2
    reader = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', film, '-vf', f'scale={WIDTH}:{HEIGHT}:flags=lanczos', *RAW, '-'], stdout=subprocess.PIPE)
    room = BoundedSemaphore(WORKERS * 2)   # keeps the decoded film from piling up in memory
    jobs = []
    with ThreadPoolExecutor(WORKERS) as pool:
        while len(pixels := reader.stdout.read(size)) == size:
            target = folder / f'{len(jobs):04d}.avif'
            room.acquire()
            job = pool.submit(lambda p=pixels, t=target: t.exists() or encode(p, t))
            job.add_done_callback(lambda _: room.release())
            jobs.append(job)
    for job in jobs:
        job.result()
    if reader.wait() or not jobs:
        sys.exit('The film could not be read to the end.')
    print(len(jobs), 'pictures,', round(sum(f.stat().st_size for f in folder.glob('*.avif')) / 1e6, 1), 'MB')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
