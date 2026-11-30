---
name: memory-book
description: Make a Memory Book, a small open sketchbook of memories someone shares with a person they love. The book opens right away as an Artifact; Claude asks for one to four favourite moments with that person, paints each one into a small living painting on its own page, and the person signs it and sends the book as a link the other one can page through. Use when someone wants to make a memory book, a painted letter, or a gift of shared memories for a friend, partner or family member, or types /memory-book.
---

# Memory Book

An open sketchbook as a claude.ai Artifact. On the left page a memory someone shares with a person they love,
in their handwriting; on the right page the place of that memory as a small living painting (it moves, and the
pointer touches it). Up to four memories, one spread each, signed with their name. Whoever they share the page
with sees exactly that book and turns its pages.

Everything the book needs is in `app/` next to this file. The person should not have to do anything but run
the skill and answer one question: the book opens at once, you ask for their moments, and you paint them in.

## Make a book

1. **Copy `app/`** (the folder next to this file, with its subfolders) into your scratchpad or the working
   directory, so the Artifact tool may publish from there. Keep every path as it is.

2. **Read what you publish.** Read every text file of the copy (`index.html`, `sketchbook.js`, `live-paint.js`,
   `paper.js`, `letter-scenes.js`, `film-paintings.js`, `lib.js`, `hand-glyphs.js`, `toast-lite.js`,
   `sketchbook.css`, `book.json`, `vendor/lisse.js`, `vendor/chunk-*.js`, `vendor/LICENSE-lisse.txt`) and look
   at the pictures in `assets/`. What they are: the page and its scene (`sketchbook.js`), live painting through
   Claude (`live-paint.js`), the painting kit and the book's own hand-painted places (`paper.js`,
   `letter-scenes.js`, `film-paintings.js`), the handwriting as pen strokes (`hand-glyphs.js`, numbers only),
   and `@lisse/core` for 60 % corner smoothing (`vendor/`, MIT, unchanged). `book.json` is `null`: the book is
   empty until it is filled.

3. **Publish it right away**, before you ask anything, so the book is already open beside the chat while they
   think. Use the Artifact tool (call its quickstart first if this session has not published yet):
   - `file_path`: the copy's `index.html`
   - `files`: every other file of the copy, each at its path relative to `app/`, for example
     `{"sketchbook.js": "<copy>/sketchbook.js", "vendor/lisse.js": "<copy>/vendor/lisse.js",
     "assets/bg.webp": "<copy>/assets/bg.webp", "book.json": "<copy>/book.json", …}` (every file except
     `index.html`, including `vendor/LICENSE-lisse.txt`, the library's MIT notice)
   - `capabilities`: `{"sample": {"images": true}, "artifact": {}, "user": {}}`
     (`sample`: the page asks Claude to paint what is typed into it, with an attached photo; `artifact`: it
     saves the book into its own `book.json`; `user`: it tells the book's owner, who goes on writing, from
     everyone else, who reads)
   - `title`: `Memory Book`; `icon`: `book`

   A freshly published Artifact opens in the preview by itself. Publish the files unchanged; never edit the code.

4. **Ask, in the same reply, in the person's language**, short and warm, nothing technical. For example:
   > Your memory book is open on the right. Who is it for? Tell me one to four moments you share with them,
   > a favourite memory each, a sentence is enough. And the name you want to sign it with.
   > (You can also write straight into the book: it paints each memory as you send it.)

5. **When they answer, paint their moments into the book:**
   - One page per moment, at most four, in the order they gave. Keep their words; only tidy spelling and
     make each one a single sentence (under 160 characters).
   - Paint each one yourself, exactly the way the page asks Claude to: read `prompt()` and `RULES` in
     `live-paint.js` and follow them (the place, never people; `vec3 scene(vec2 p)` in GLSL ES 3.00 with only
     the uniforms and helpers listed there; the region and portrait cut; slow motion through `uLoop`; one
     pointer gesture; `uRise` while it arrives). Learn the style from `letter-scenes.js` and
     `film-paintings.js`. Check your GLSL carefully: a page whose painting does not compile shows one of the
     book's own places instead.
   - Write the copy's `book.json` as
     `{"name": "<their name>", "pages": [{"text": "<memory>", "which": -1, "glsl": "<scene>", "look": "day" | "dawn" | "night", "palette": ["oklch(L C H)", … 7 colours] }, …]}`
   - Publish again with the same `file_path` and only `"book.json"` in `files`. If the book was saved from the
     page in the meantime, read the Artifact's current `book.json` first and keep its pages.
   - Tell them in a line or two: the book on the right now holds their pages; they can turn them, add more
     there (up to four), and press "Save and send to a friend", then share the page with them (Share in
     claude.ai). The one who gets it sees the finished book, read-only.

   If they would rather write in the book themselves, let them: every memory sent there is painted by the page
   (about a minute; it asks once for permission to use Claude on their own account), and they sign it there.

## What happens in the page

- A memory typed into the book becomes a prompt to Claude (`live-paint.js`): paint the place as a GLSL
  `scene(p)` in the style of a painted miniature, never with people in it, plus a palette and a look. The page
  compiles the scene; if it does not compile, Claude gets the error and one more try; if that fails as well,
  one of the book's own hand-painted places stands in, and the page says so.
- Saved books live in `book.json` inside the artifact. The owner (anyone who can edit the artifact) opens it
  to the writing page with the book; everyone else opens it to the book itself, read-only.

## Limits

- It needs a Claude app that can publish Artifacts (claude.ai, the Claude desktop app, Claude Code in the app).
- Who can open the link is decided by the page's sharing settings in claude.ai.
- Saving is refused for people who can only view the page; they read the book.
