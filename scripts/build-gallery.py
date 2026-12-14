"""Build the single, ready-to-paint gallery images from the untouched masters.

Run with Python 3 and Pillow. The iframe keeps its master in data-display-src
and its small emergency fallback in data-preview. Never overwrite either.
"""
from functools import partial
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FIGMA = ROOT / 'assets/figma'


def web_image(master, slide):
    # On a phone each half of a spread can fill the screen. Keep the extra
    # pixels for small lettering, and preserve the gutters' transparency.
    spread = slide.startswith(('hc-andersen-', 'lamu-slenis-', 'amourlinen-'))
    photo = slide in ('amourlinen-1', 'amourlinen-4', 'hc-andersen-4')
    with Image.open(master) as image:
        if spread and not photo:
            edge, quality = 2800, 84
        elif image.width > image.height:
            edge, quality = 2400, 81
        else:
            edge, quality = 1800, 82
        image.thumbnail((edge, edge), Image.Resampling.LANCZOS)
        data = BytesIO()
        image.save(data, 'WEBP', quality=quality, method=5)
    if len(data.getvalue()) >= master.stat().st_size:
        return master
    digest = sha256(data.getvalue()).hexdigest()[:10]
    output = master.with_name(f'{slide}-{digest}-web.webp')
    output.write_bytes(data.getvalue())
    return output


def build(slide, match):
    tag = match.group()
    master = ROOT / re.search(r'data-display-src="([^"]+)"', tag)[1]
    fallback = re.search(r'data-preview="([^"]+)"', tag) or re.search(r'(?<!-)src="([^"]+)"', tag)
    image = web_image(master, slide)
    print(slide, master.stat().st_size, image.stat().st_size, flush=True)
    tag = re.sub(r' data-preview="[^"]+"', '', tag)
    return re.sub(r'(?<!-)src="[^"]+"', f'src="{image.relative_to(ROOT)}" data-preview="{fallback[1]}"', tag)


if __name__ == '__main__':
    for frame in sorted((FIGMA / 'frames').glob('*.html')):
        html = frame.read_text()
        updated = re.sub(r'<img\b[^>]*data-display-src="[^>]*>', partial(build, frame.stem), html)
        if html != updated:
            frame.write_text(updated)
