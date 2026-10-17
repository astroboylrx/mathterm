#!/usr/bin/env python3
"""Build the bundled CJK fallback font from Sarasa Term SC Nerd.

Terminal text is drawn in JuliaMono, which has no CJK; the font list falls
back to Sarasa Term SC Nerd for that. Only code points JuliaMono lacks are
ever drawn from it, so only those are kept, minus Hangul and the CJK extension
blocks (rare characters), which fall back to system fonts. What remains is
every CJK Unified Ideograph, kana, CJK punctuation and fullwidth forms. The
layout tables go too: a terminal draws cell by cell, and this build's GSUB
does not parse.

Requires fontTools and brotli (pip install fonttools brotli).

    python scripts/build-cjk-font.py /path/to/dir/with/sarasa/ttf

reads SarasaTermSCNerd-Regular.ttf and SarasaTermSCNerd-Bold.ttf from that
directory and writes assets/fonts/SarasaTermSCNerd-CJK-{Regular,Bold}.woff2.
"""
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, 'assets', 'fonts')
PRIMARY = os.path.join(FONTS, 'JuliaMonoNerdFontMono-Regular.woff2')
STYLES = ('Regular', 'Bold')
DROP_TABLES = ['GSUB', 'GPOS', 'GDEF', 'hdmx', 'vmtx', 'vhea', 'VDMX', 'LTSH', 'kern']


def is_hangul(cp):
    return (0x1100 <= cp <= 0x11FF or 0x3130 <= cp <= 0x318F
            or 0xA960 <= cp <= 0xA97F or 0xAC00 <= cp <= 0xD7FF)


def is_cjk_extension(cp):
    return 0x3400 <= cp <= 0x4DBF or cp >= 0x20000


def build(src_dir, style, primary):
    src = os.path.join(src_dir, f'SarasaTermSCNerd-{style}.ttf')
    font = TTFont(src)
    keep = {cp for cp in font.getBestCmap()
            if cp not in primary and not is_hangul(cp) and not is_cjk_extension(cp)}
    opts = subset.Options()
    opts.layout_features = []
    opts.drop_tables += DROP_TABLES
    opts.name_IDs = ['*']
    opts.name_languages = ['*']
    opts.notdef_outline = True
    opts.glyph_names = False
    subsetter = subset.Subsetter(opts)
    subsetter.populate(unicodes=keep)
    subsetter.subset(font)
    font.flavor = 'woff2'
    out = os.path.join(FONTS, f'SarasaTermSCNerd-CJK-{style}.woff2')
    font.save(out)
    hanzi = sum(1 for cp in keep if 0x4E00 <= cp <= 0x9FFF)
    print(f'{os.path.relpath(out, ROOT)}: {len(keep)} code points ({hanzi} hanzi), '
          f'{os.path.getsize(out) / 1e6:.2f} MB')


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    primary = set(TTFont(PRIMARY).getBestCmap())
    for style in STYLES:
        build(sys.argv[1], style, primary)


if __name__ == '__main__':
    main()
