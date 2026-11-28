#!/usr/bin/env python3
"""Writes two-chapter.epub, the book fixture for pdf_decode_abi/book.mjs.

Two short chapters of text written for this repo (no copyright). Chapter one
opens with its title in an <hgroup> that the book's own CSS pushes down by
20em: the shim's user stylesheet zeroes hgroup margins, as the tablet's
MuPDF 1.17 (which doesn't know hgroup) does. Chapter two holds an image the
archive doesn't have and one on a remote host: neither is ever fetched, and
a paragraph pairing "abcd" with "ab<U+FEFF>cd": the invisible character must
take no width, as in the tablet's layout (Noto Serif, the shim's fallback),
and one of words with soft hyphens, where the tablet breaks lines.

Also writes, given a second path, claims-1536mib.epub: a one-chapter book
whose chapter's zip entry states 1.5 GiB inflated (its real bytes are a few
dozen). MuPDF allocates an entry's stated size before inflating it, so this is
a zip bomb's cost without its bulk: the viewer must say it couldn't load it.

Usage: python3 make_two_chapter_epub.py two-chapter.epub [claims-1536mib.epub]
"""
import struct
import sys
import zipfile

SENTENCE = (
    "The harbour lay quiet under a grey sky, and the boats knocked softly "
    "against the stones while the gulls argued over what the tide had left. "
)
CHAPTER_ONE = ('<p>Skip to <a href="two.xhtml">chapter two</a>, or read '
               '<a href="https://example.org/harbour">about the harbour</a>.</p>\n'
               + "".join(f"<p>{SENTENCE * 6}</p>\n" for _ in range(12)))
# Long words with soft hyphens (U+00AD): the tablet's reader breaks lines at
# them, as `hyphens: manual` does; `none` would not.
SOFT = " ".join(["quix\u00adot\u00adic\u00adal\u00adly"] * 60)
CHAPTER_TWO = "".join(f"<p>{SENTENCE * 5}</p>\n" for _ in range(10))

def xhtml(title, body, css):
    return f"""<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{title}</title>
<style>{css}</style></head><body>{body}</body></html>"""

FILES = {
    "META-INF/container.xml": """<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>""",
    "book.opf": """<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">inkhold-two-chapter</dc:identifier>
<dc:title>Two Chapters</dc:title><dc:language>en</dc:language></metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="c1" href="one.xhtml" media-type="application/xhtml+xml"/>
<item id="c2" href="two.xhtml" media-type="application/xhtml+xml"/>
</manifest>
<spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>""",
    "nav.xhtml": xhtml("Contents", '<nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><ol>'
                       '<li><a href="one.xhtml">One</a></li><li><a href="two.xhtml">Two</a></li></ol></nav>', ""),
    "one.xhtml": xhtml("One", f"<hgroup><h1>One</h1></hgroup>\n{CHAPTER_ONE}",
                       "hgroup { margin-top: 20em } p { hyphens: auto }"),
    "two.xhtml": xhtml("Two", '<h1>Two</h1><p>abcd ab\ufeffcd</p><p>' + SOFT + '</p><p><img src="missing.png" alt=""/>'
                       '<img src="https://example.invalid/remote.png" alt=""/></p>\n' + CHAPTER_TWO, ""),
}

with zipfile.ZipFile(sys.argv[1], "w") as z:
    # The mimetype first and stored, as the EPUB container spec requires.
    z.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip", compress_type=zipfile.ZIP_STORED)
    for name, text in FILES.items():
        info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
        z.writestr(info, text, compress_type=zipfile.ZIP_DEFLATED)

if len(sys.argv) > 2:
    CLAIM = 1536 * 1024 * 1024
    with zipfile.ZipFile(sys.argv[2], "w") as z:
        z.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        opf = FILES["book.opf"].replace(
            '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n', ""
        ).replace('<item id="c2" href="two.xhtml" media-type="application/xhtml+xml"/>\n', "").replace('<itemref idref="c2"/>', "")
        for name, text in (("META-INF/container.xml", FILES["META-INF/container.xml"]), ("book.opf", opf)):
            z.writestr(zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0)), text, compress_type=zipfile.ZIP_DEFLATED)
        z.writestr(zipfile.ZipInfo("one.xhtml", date_time=(2026, 1, 1, 0, 0, 0)),
                   xhtml("One", "<p>x</p>", ""), compress_type=zipfile.ZIP_DEFLATED)
    data = bytearray(open(sys.argv[2], "rb").read())
    name = b"one.xhtml"
    # The uncompressed size: local header offset 22, central directory 24.
    for sig, at in ((b"PK\x03\x04", 22), (b"PK\x01\x02", 24)):
        i = data.find(sig)
        while i >= 0:
            n = struct.unpack_from("<H", data, i + (26 if sig == b"PK\x03\x04" else 28))[0]
            head = 30 if sig == b"PK\x03\x04" else 46
            if data[i + head:i + head + n] == name:
                struct.pack_into("<I", data, i + at, CLAIM)
            i = data.find(sig, i + 4)
    open(sys.argv[2], "wb").write(data)
