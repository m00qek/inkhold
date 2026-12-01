// A book's text for Find comes from the browser's own decoder, page by page:
// the server never reads a book.
import { describe, expect, it } from "vitest";
import { bookTextTransport } from "../../src/pages/pdf/bookText";

const word = (t: string) => ({ t, x: 0, y: 0, w: 1, h: 1, l: 0 });

describe("a book's text", () => {
  it("is one segment per laid-out page, numbered as the viewer's pages are", async () => {
    const pages = [[word("Call"), word("me"), word("Ishmael.")], [], [word("Some"), word("years")]];
    const transport = bookTextTransport(() => ({ pageCount: pages.length, alive: () => true, pageWords: async (p: number) => pages[p]! }));
    const text = await transport("0123456789abcdef0123456789abcdef", null);
    expect(text.md5).toBe("0123456789abcdef0123456789abcdef");
    expect(text.segmentCount).toBe(3);
    // An empty page has no segment; its number still counts.
    expect(text.segments).toEqual([
      { p: 0, o: null, l: null, t: "Call me Ishmael." },
      { p: 2, o: null, l: null, t: "Some years" },
    ]);
  });

  it("keeps reading through a keystroke's abort, so typing never restarts it", async () => {
    const ac = new AbortController();
    let asked = 0;
    const transport = bookTextTransport(() => ({
      pageCount: 5,
      alive: () => true,
      pageWords: async () => {
        if (++asked === 2) ac.abort();
        return [word("x")];
      },
    }));
    const text = await transport("0123456789abcdef0123456789abcdef", null, ac.signal);
    expect(text.segments).toHaveLength(5);
  });

  it("stops when the book it started on is closed", async () => {
    let open = true;
    let asked = 0;
    const transport = bookTextTransport(() => ({
      pageCount: 100,
      alive: () => open,
      pageWords: async () => {
        if (++asked === 3) open = false;
        return [word("x")];
      },
    }));
    await expect(transport("0123456789abcdef0123456789abcdef", null)).rejects.toThrow();
    expect(asked).toBe(3);
  });

  it("is unavailable while no book is open", async () => {
    const transport = bookTextTransport(() => null);
    await expect(transport("0123456789abcdef0123456789abcdef", null)).rejects.toThrow();
  });
});
