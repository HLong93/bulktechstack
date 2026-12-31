"""Regenerate the small reticle mark using just the Python standard library."""
from math import hypot
from pathlib import Path
from struct import pack
from zlib import compress, crc32


def chunk(tag, content):
    return pack('>I', len(content)) + tag + content + pack('>I', crc32(tag + content))


def pixel(x, y):
    r = hypot(x, y)
    if max(abs(x), abs(y)) > .78 and hypot(abs(x) - .78, abs(y) - .78) > .22 and min(abs(x), abs(y)) > .78:
        return (0, 0, 0, 0)
    if r < .21 or (min(abs(x), abs(y)) < .064 and .44 < r < .87):
        return (46, 196, 214, 255)
    if .52 < r < .65:
        return (243, 242, 238, 255)
    return (9, 10, 12, 255)


def png(size):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            samples = [pixel((x + i / 4 + .125) * 2 / size - 1, (y + j / 4 + .125) * 2 / size - 1)
                       for i in range(4) for j in range(4)]
            raw.extend(sum(channel) // 16 for channel in zip(*samples))
    header = pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', compress(raw, 9)) + chunk(b'IEND', b'')


if __name__ == '__main__':
    target = Path(__file__).resolve().parent / 'icons'
    target.mkdir(exist_ok=True)
    for width in (16, 32, 48, 128):
        (target / f'{width}.png').write_bytes(png(width))
