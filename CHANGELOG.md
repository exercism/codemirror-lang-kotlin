## 1.0.2

Keywords and built-ins are completed after another word and a space, as in `return fal`.

The word being typed is no longer offered as a name it declares itself.

## 1.0.1

The README is restructured. This release is the first published from GitHub Actions, with npm provenance.

## 1.0.0

This is Exercism's first release of the package, published as
`@exercism/codemirror-lang-kotlin`. It adds completion of the names in scope,
snippets and standard library functions, and parses a primary constructor that
starts on the line after the class name.

### New features

Completion for the names declared in the file, offered only where each one is
in scope, through the new `localCompletionSource`.

Snippets for functions, classes, `when`, loops, `if` and `try`, exported as
`snippets`.

After a `.`, `kotlinCompletion` offers the functions called on a value and
leaves out keywords. It offers nothing inside strings or comments.

### Bug fixes

A primary constructor may start on the line after the class name.

## 0.1.1 (2026-08-06)

The repository link, which npm renders as a link and a browser cannot follow
with `git+` in front of it.

## 0.1.0 (2026-08-02)

### First release

Kotlin language support: a Lezer grammar covering Kotlin 2.2, plus
highlighting, folding, indentation and completion.

CodeMirror has never shipped Kotlin and no Lezer grammar for it existed. What
stands in for one is the C-family stream mode ported from CodeMirror 5, which
colours a keyword list, builds no tree, and predates string templates, raw
strings, labels and annotations.

The grammar was developed against 6 589 files from ktor, detekt,
kotlinx.coroutines, Exposed, kotlinx.serialization and okio, of which 97.33%
parse with no error node.
