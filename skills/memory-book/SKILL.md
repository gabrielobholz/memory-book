---
name: memory-book
description: Make a Memory Book, a small open sketchbook of memories someone shares with a person they love. Each memory they write (with an optional photo of the place) is painted by Claude into a small living painting, they sign it with their name, and the finished book is saved and sent as a link the other person can page through. Use when someone wants to make a memory book, a painted letter, or a gift of shared memories for a friend, partner or family member, or types /memory-book.
---

# Memory Book

An open sketchbook as a claude.ai Artifact. On the left page the person writes a memory they share with
someone; on the right page Claude paints the place of that memory as a small living painting (it moves, and
the pointer touches it). They sign it with their name, can add up to four memories (one spread each), and save
the book. Whoever they share the page with sees exactly that book, in their handwriting, and turns its pages.

Everything the book needs is in `app/` next to this file. Your job is only to publish it and explain it.

## Make a book

1. **Copy `app/`** (the folder next to this file, with its subfolders) into your scratchpad or the working
   directory, so the Artifact tool may publish from there. Keep every path as it is.

2. **Read what you publish.** Read every text file of the copy (`index.html`, `sketchbook.js`, `live-paint.js`,
   `paper.js`, `letter-scenes.js`, `lib.js`, `hand-glyphs.js`, `toast-lite.js`, `sketchbook.css`, `book.json`,
   `vendor/lisse.js`, `vendor/chunk-*.js`, `vendor/LICENSE-lisse.txt`) and look at the pictures in `assets/`. What they are:
   the page and its scene (`sketchbook.js`), live painting through Claude (`live-paint.js`), the painting kit
   and its two hand-painted fallback places (`paper.js`, `letter-scenes.js`), the handwriting as pen strokes
   (`hand-glyphs.js`, numbers only), and `@lisse/core` for 60 % corner smoothing (`vendor/`, MIT, unchanged).
   `book.json` is `null`: the book is empty until it is saved.

3. **Publish** with the Artifact tool (call its quickstart first if this session has not published yet):
   - `file_path`: the copy's `index.html`
   - `files`: every other file of the copy, each at its path relative to `app/`, for example
     `{"sketchbook.js": "<copy>/sketchbook.js", "vendor/lisse.js": "<copy>/vendor/lisse.js",
     "assets/bg.webp": "<copy>/assets/bg.webp", "book.json": "<copy>/book.json", …}` (every file except
     `index.html`, including `vendor/LICENSE-lisse.txt`, the library's MIT notice)
   - `capabilities`: `{"sample": {"images": true}, "artifact": {}, "user": {}}`
     (`sample`: the page asks Claude to paint, with the attached photo; `artifact`: it saves the book into
     its own `book.json`; `user`: it tells the book's owner, who goes on writing, from everyone else, who reads)
   - `title`: `Memory Book`, or `Memory Book for <name>` when the person said who it is for; `icon`: `book`

   Publish the files unchanged. Every new book is a new publish of the same files; never edit the code.

4. **Give the link** and say in a few short lines how it works:
   - Write a memory you share with them in the box at the bottom. With the camera you can attach a photo of
     the place; it is only used as the reference for the painting. Claude paints it on the right page, which
     takes about a minute. The page asks once for permission to use Claude (it uses your own Claude account).
   - Sign it with your name, then add more memories if you like (up to four, "Add another memory").
   - "Save and send to a friend" saves the book into the page. Then share the page with them (Share in
     claude.ai); they see the finished book and can turn the pages.

## What happens in the page

- Each memory becomes a prompt to Claude (`live-paint.js`): paint the place as a GLSL `scene(p)` in the style
  of a painted miniature (one warm light against one cool shade, everything from soft noise, something always
  moving, one meaningful pointer gesture), never with people in it, plus a palette and a look. The page
  compiles the scene; if it does not compile, Claude gets the error and one more try; if that fails as well, one
  of the book's own hand-painted places stands in, and the page says so.
- Saved books live in `book.json` inside the artifact. The owner (anyone who can edit the artifact) opens it
  to the writing page with the book; everyone else opens it to the book itself, read-only.

## Limits

- It needs a Claude app that can publish Artifacts (claude.ai, the Claude desktop app, Claude Code in the app).
- Who can open the link is decided by the page's sharing settings in claude.ai.
- Saving is refused for people who can only view the page; they read the book.
