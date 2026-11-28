// A book's text for Find in the document viewer. The server never reads a book
// (its pages exist only once this browser's decoder lays it out), so the text
// is the decoder's own words, page by page, in the shape the server's text
// record has: one segment per page, `p` the 0-based page. Moby Dick's 679
// pages take ~0.7 s and give ~1.1 MiB. Never stored: the layout, not the
// file, decides the pages.
//
// A keystroke's abort is ignored: it is meant for a cheap fetch, and here it
// would restart a whole-book read on every pause in typing (the next search
// joins this one instead). What stops it is the book closing.

import { DocumentTextUnavailable, type DocumentText, type TextTransport } from "../../search/docText";
import type { PdfWord } from "../../render/pdfWire";

/** The open book, or null when none is. */
export interface OpenBook {
  pageCount: number;
  pageWords(page: number): Promise<PdfWord[]>;
  /** False once this book is no longer the one open. */
  alive(): boolean;
}

export function bookTextTransport(book: () => OpenBook | null): TextTransport {
  return async (md5): Promise<DocumentText> => {
    const b = book();
    if (!b) throw new DocumentTextUnavailable(md5);
    const segments: DocumentText["segments"][number][] = [];
    for (let p = 0; p < b.pageCount; p++) {
      const words = await b.pageWords(p);
      if (!b.alive()) throw new DocumentTextUnavailable(md5);
      const t = words.map((w) => w.t).join(" ");
      if (t) segments.push({ p, o: null, l: null, t });
    }
    return { md5, indexVersion: 0, segmentCount: b.pageCount, segments };
  };
}
