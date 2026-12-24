# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A written course, not software: an eight-week secular guide to the Buddha's Eightfold Path, in plain Markdown. It is read on GitHub and as a website built from the same files. The Markdown is the source of truth: never edit words anywhere else.

"Secular" is an editorial constraint. The course leaves out supernatural elements and stays with what can be observed in experience. For example, karma is presented as intention and cause and effect, and samsara as the observable cycle of craving.

## Structure

- `eightfold-path/<week>-right-<factor>/<day>-<slug>.md`: 56 lessons, eight weeks of seven days. Commit messages refer to lessons as `w3d1` (week 3, day 1), which is `3-right-speech/01-*.md`.
- `README.md`: the introduction and the only table of contents. Adding, renaming, or retitling a lesson means updating its link here by hand. Link text is often shorter than the lesson's own title.
- `overview-tldr.md`: a condensed version of the whole path. Check it when a lesson's core teaching changes.
- `meditation.md`: a meditation cheat sheet (why, how, and noting) that lessons in weeks 1, 7 and 8 link to. It only sums up what the lessons teach, so add new teaching to a lesson first. `meditation-cheat-sheet.pdf` is the same text on one printed page, so it needs remaking when this file changes.
- `eightfold-path/images/`: images, linked from lessons as `../images/<file>`.
- `site/`: the website generator. `.github/workflows/site.yml` rebuilds and publishes the site on every push to `main`. To test locally: `cd site && npm ci && npm run build && npm run check`. The build fails if a lesson is missing from `README.md` or its two heading lines don't follow the format below, and the check fails if a page's text differs from its Markdown or an internal link is broken.

Lessons are written to be read in order. They refer back ("Yesterday we introduced...", "which we explored in Week 2") and hand off to the next factor, so moving or substantially rewriting one can break references in its neighbors. Day 1 of a week introduces the factor, and day 7 integrates the week and leads into the next.

Some topics are deliberately revisited, so read the earlier treatment before editing the later one:

- Five Hindrances: w1d6 (concept), w7d3 (in mindfulness practice), w8d3 (as meditation distractions)
- RAIN: introduced in w2d5, deepened in w6d3
- Speaking truth to power: w3d4 (activism), w5d4 (workplace)
- Digital life: w3d1, w3d3 and w3d5 (speech), w4d6 (ethics), w5d5 (work)

## Lesson format

```markdown
# The Eightfold Path: A Practical Guide
## Week N, Day N: Right Factor - Lesson Title

### Opening section
...
### Practical Reflection
(questions for the reader)

### Today's Practice
(one concrete exercise for the day)
```

- Weeks 1-4 have a `### Practical Reflection` section in every lesson. From mid-week 5 on, most lessons go straight to `### Today's Practice`. Day 7 lessons may use `### This Week's Practice` or `### Weekly Integration Practice`, and sometimes `### Looking Ahead`.
- `###` is the lowest heading level in lessons. Subsections use a bold line instead.
- Pali terms are italicized in parentheses after the English: `impermanence (*anicca*)`.
- Quotations are blockquotes. The source is usually named in the sentence before the quote, sometimes after it.
- Sources are cited with inline links or `[^1]` footnotes at the end of the file.

## Voice

Warm and direct, addressing the reader as "you" and the shared practice as "we". Lessons favor gradual practice over perfection, and pair Buddhist teaching with contemporary research, writers, and examples. The course is openly engaged with social issues (structural harm, climate, LGBTQ+ rights, racial justice), so treat that as intended content, not something to neutralize.
