# Memory Book

A skill for Claude: an open sketchbook where you write the memories you share with someone you love. Claude
paints each one into a small living painting, you sign it, and you send the book as a link. They turn its pages.

Made by [Rava Labs](https://www.ravalabs.com).

## Install

```bash
npx skills add gabrielobholz/memory-book
```

Then ask Claude for a memory book, or type `/memory-book`.

## What is in it

- `skills/memory-book/SKILL.md`: what Claude does (publish the book as an Artifact and explain it)
- `skills/memory-book/app/`: the book itself, plain files, published as they are

The page is built from the sketchbook scene in Gabriel's Explore XPosts gallery. `app/vendor/` holds
[@lisse/core](https://www.npmjs.com/package/@lisse/core) (MIT, see `LICENSE-lisse.txt`).
