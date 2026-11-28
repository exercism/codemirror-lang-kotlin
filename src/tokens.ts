import {ContextTracker, ExternalTokenizer, InputStream, Stack} from "@lezer/lr"
import {
  spaces,
  newline,
  LineComment,
  BlockComment,
  DocComment,
  insertSemi,
  noSemi,
  identifier,
  capitalIdentifier,
  constantIdentifier,
  backtickIdentifier,
  TypeArgsStart,
  TypeArgsEnd,
  LessOp,
  StringStart,
  StringContent,
  StringEnd,
  RawStart,
  RawContent,
  RawEnd,
  Escape,
  TemplateVar,
  TemplateOpen,
  DollarString,
  _class,
  _interface
} from "./parser.terms.js"

const enum Ch {
  EOF = -1,
  Tab = 9,
  Newline = 10,
  VTab = 11,
  FormFeed = 12,
  Return = 13,
  Space = 32,
  Bang = 33,
  Quote = 34,
  Dollar = 36,
  Amp = 38,
  ParenL = 40,
  ParenR = 41,
  Star = 42,
  Comma = 44,
  Dash = 45,
  Dot = 46,
  Slash = 47,
  Digit0 = 48,
  Digit9 = 57,
  Colon = 58,
  Semicolon = 59,
  Lt = 60,
  Eq = 61,
  Gt = 62,
  Quest = 63,
  At = 64,
  UpperA = 65,
  UpperZ = 90,
  BracketL = 91,
  BracketR = 93,
  Underscore = 95,
  Backtick = 96,
  LowerA = 97,
  LowerU = 117,
  LowerZ = 122,
  BraceL = 123,
  Bar = 124,
  BraceR = 125,
  NonAscii = 161
}

// ── Line breaks ───────────────────────────────────────────────────────────────

// Whether a line break has been crossed since the last token that meant
// anything. Whitespace and comments carry the answer forward; everything else
// replaces it.
//
// The tracker also remembers when the last word was the name of a class. Kotlin
// lets a primary constructor start on the line after that name, and a bracket
// in that place opens the constructor rather than a new statement:
//
//     class RotationalCipher
//         (var key: Int) {
const enum Context {
  None = 0,
  Newline = 1,
  ClassKeyword = 2,
  ClassName = 4
}

export const trackNewline = new ContextTracker<number>({
  start: Context.None,
  shift(context, term) {
    if (term == LineComment || term == BlockComment || term == DocComment || term == spaces)
      return context
    if (term == newline) return context | Context.Newline
    if (term == _class || term == _interface) return Context.ClassKeyword
    if (context == Context.ClassKeyword && isNameTerm(term)) return Context.ClassName
    return Context.None
  },
  strict: false
})

function isNameTerm(term: number) {
  return term == identifier || term == capitalIdentifier ||
    term == constantIdentifier || term == backtickIdentifier
}

function crossedNewline(stack: Stack) {
  return (stack.context & Context.Newline) != 0
}

// The tokens Kotlin allows a line break to stand in front of. Everything here
// continues the expression above it; everything else begins a new statement.
//
// The list is the language reference read one production at a time. `NL* '.'`
// in a navigation suffix is why a chain of calls may be broken across lines,
// `NL* '&&'` and `NL* elvis` are why a long condition may be, and the absence
// of the same in `additiveExpression` is why `a` and `-b` on two lines are two
// statements rather than a subtraction. A word is checked to its end, so
// `elsewhere` at the start of a line is not read as an `else`.
const continuingWords = ["as", "by", "else", "finally"]

// Three of the words that carry a line on are also ordinary names, and Kotlin
// lets them be: `where?.let { }`, `catch<Throwable> { }` and `set.addAll(x)` are
// all somebody's variable or somebody's function. Each is told from the keyword
// by what follows it.
//
//     if (toAdd.isEmpty()) return false
//     set.addAll(toAdd)
//
// An accessor is followed by its brackets or by the end of its line; a `catch`
// clause always opens a bracket; and a `where` clause names a type parameter and
// then bounds it with a colon. Anything else is a name, and the line above it
// has ended.

const accessorWords = ["get", "set"]

// The words that may stand between a line break and an accessor, which is the
// one place a line has to be read further than its first word.
//
//     var name: String = ""
//         private set
//
// `private` opens a declaration everywhere else in the language, so the only
// thing that says this line belongs to the property above it is the `set` four
// characters later. Kotlin's own parser looks the same distance ahead.
const accessorModifiers = [
  "private", "protected", "internal", "public", "inline", "external", "final",
  "open", "override", "abstract"
]

function isIdentifierChar(ch: number) {
  return (
    (ch >= Ch.LowerA && ch <= Ch.LowerZ) ||
    (ch >= Ch.UpperA && ch <= Ch.UpperZ) ||
    (ch >= Ch.Digit0 && ch <= Ch.Digit9) ||
    ch == Ch.Underscore ||
    ch >= Ch.NonAscii
  )
}

function isIdentifierStart(ch: number) {
  return (
    (ch >= Ch.LowerA && ch <= Ch.LowerZ) ||
    (ch >= Ch.UpperA && ch <= Ch.UpperZ) ||
    ch == Ch.Underscore ||
    ch >= Ch.NonAscii
  )
}

function isSpace(ch: number) {
  return ch == Ch.Space || ch == Ch.Tab || ch == Ch.Return || ch == Ch.Newline ||
    ch == Ch.VTab || ch == Ch.FormFeed || ch == 133 || ch == 160 || ch >= 8192
}

/// Whether what stands at the cursor carries the line above it on.
function continuesLine(input: InputStream) {
  const next = input.next
  switch (next) {
    case Ch.Dot:
    case Ch.Comma:
    case Ch.ParenR:
    case Ch.BracketR:
    case Ch.Colon:
    case Ch.Semicolon:
    case Ch.Quest:
    case Ch.Eq:
    case Ch.BraceL:
      return true
    case Ch.Amp:
      return input.peek(1) == Ch.Amp
    case Ch.Bar:
      return input.peek(1) == Ch.Bar
    case Ch.Dash:
      return input.peek(1) == Ch.Gt
  }

  if (!isIdentifierStart(next)) return false

  let at = 0
  // Four words is `private` `inline` `get`, and one to spare. A run longer than
  // that is not an accessor and is not worth reading.
  for (let word = 0; word < 4; word++) {
    let length = 0
    while (isIdentifierChar(input.peek(at + length))) length++
    if (!length) return false
    if (wordAt(input, at, length, continuingWords)) return true
    if (wordAt(input, at, length, accessorWords)) return isAccessor(input, at + length)
    if (wordAt(input, at, length, ["catch"])) return skipBlanks(input, at + length) == Ch.ParenL
    if (wordAt(input, at, length, ["where"])) return isConstraint(input, at + length)
    if (!wordAt(input, at, length, accessorModifiers)) return false
    at += length
    while (input.peek(at) == Ch.Space || input.peek(at) == Ch.Tab) at++
  }
  return false
}

/// Whether the `get` or `set` ending at `at` is an accessor rather than a name.
function isAccessor(input: InputStream, at: number) {
  const next = skipBlanks(input, at)
  return next == Ch.ParenL || next == Ch.Newline || next == Ch.Return || next == Ch.EOF
}

/// Whether the `where` ending at `at` opens a type constraint, which names a
/// type parameter and then bounds it: `where T : Comparable<T>`.
function isConstraint(input: InputStream, at: number) {
  let pos = at
  while (input.peek(pos) == Ch.Space || input.peek(pos) == Ch.Tab) pos++
  if (!isIdentifierStart(input.peek(pos))) return false
  while (isIdentifierChar(input.peek(pos))) pos++
  return skipBlanks(input, pos) == Ch.Colon
}

/// The first character at or after `at` that is not a space or a tab.
function skipBlanks(input: InputStream, at: number) {
  let pos = at
  while (input.peek(pos) == Ch.Space || input.peek(pos) == Ch.Tab) pos++
  return input.peek(pos)
}

function wordAt(input: InputStream, at: number, length: number, words: readonly string[]) {
  for (const word of words) {
    if (word.length != length) continue
    let same = true
    for (let i = 0; i < length; i++) {
      if (input.peek(at + i) != word.charCodeAt(i)) {
        same = false
        break
      }
    }
    if (same) return true
  }
  return false
}

// The line break that ended a statement, as a token of no width.
//
// Only reached in states where the parser could shift one, because
// lezer-generator works out per state which tokenizers can say anything, so
// nothing here has to ask whether a statement was under way. Where it does
// fire it is the only reading of that position: the tokenizer is declared in
// front of the grammar's own and does not extend it, so a line break that ends
// a statement ends it rather than leaving two readings for the parser to weigh.
export const insertSemicolon = new ExternalTokenizer((input: InputStream, stack: Stack) => {
  const next = input.next
  // Let the whitespace and the comments be skipped first. Both carry the line
  // break forward, so the decision is only postponed to the token they precede.
  if (isSpace(next)) return
  if (next == Ch.Slash && (input.peek(1) == Ch.Slash || input.peek(1) == Ch.Star)) return

  if (next == Ch.BraceR || next == Ch.EOF) return input.acceptToken(insertSemi)
  if (!crossedNewline(stack)) return
  if (next == Ch.ParenL && stack.context & Context.ClassName) return
  if (continuesLine(input)) return
  input.acceptToken(insertSemi)
}, {contextual: true})

// The same answer read the other way: a token of no width that exists only
// where a line break did not.
//
// `return` is the reason it is needed. Whether the word carries a value is
// decided by what follows it, and the grammar cannot ask: on its own, `return`
// followed by a name is both a jump with a value and a jump without one
// standing in front of the next statement. Written as `(noSemi expression)?`
// the question becomes one about a token, which the tokenizer can answer, and
// the parser is left with nothing to weigh. This is the trick @lezer/javascript
// plays for the same word.
export const noSemicolon = new ExternalTokenizer((input: InputStream, stack: Stack) => {
  const next = input.next
  if (isSpace(next)) return
  if (next == Ch.Slash && (input.peek(1) == Ch.Slash || input.peek(1) == Ch.Star)) return
  if (next == Ch.BraceR || next == Ch.Semicolon || next == Ch.EOF) return
  if (!crossedNewline(stack)) input.acceptToken(noSemi)
}, {contextual: true})

// ── Angle brackets ────────────────────────────────────────────────────────────

// `Map<K, V>` and `a < b` open on the same character, and nothing in the
// character says which. Two questions settle it.
//
// Where a type belongs there is no comparison to be had, and the parser knows
// it: `canShift` on the comparison operator is false everywhere a type is being
// read. That covers `val m: Map<K, V>`, `class A<T> : B<T>()` and every
// declaration's type parameters.
//
// Where an expression belongs both are possible, and the answer is further
// along the line: a generic call is followed by the bracket or the brace of the
// call itself. `listOf<String>()` and `assertFailsWith<E> { }` are read ahead
// to their closing angle and past it, and `while (i < max)` is not, because
// what follows its `>` is nothing of the kind. The scan gives up after two
// hundred characters and on anything a type cannot hold, so a comparison chain
// is not read to the end of the file.
//
// This is the rule `codemirror-lang-swift` uses for the same character, and
// Kotlin gives it an easier time by having no operators of its own to invent.
export const angles = new ExternalTokenizer((input: InputStream, stack: Stack) => {
  if (input.next == Ch.Lt) {
    if (!stack.canShift(TypeArgsStart)) return
    if (!stack.canShift(LessOp) || genericAhead(input)) {
      input.advance()
      input.acceptToken(TypeArgsStart)
    }
    return
  }
  if (input.next == Ch.Gt && stack.canShift(TypeArgsEnd)) {
    input.advance()
    input.acceptToken(TypeArgsEnd)
  }
}, {contextual: true})

/// Whether the angle bracket at the cursor closes on something only a generic
/// call is ever followed by.
function genericAhead(input: InputStream) {
  let depth = 0
  for (let pos = 0; pos < 200; pos++) {
    const ch = input.peek(pos)
    if (ch == Ch.EOF) return false
    if (ch == Ch.Lt) {
      depth++
    } else if (ch == Ch.Dash && input.peek(pos + 1) == Ch.Gt) {
      pos++
    } else if (ch == Ch.Star && depth > 0) {
      // A star is a projection and nothing else. No comparison ever holds one,
      // so `Column<*>` needs no further reading.
      return true
    } else if (ch == Ch.Gt) {
      if (--depth == 0) {
        let after = pos + 1
        while (input.peek(after) == Ch.Space || input.peek(after) == Ch.Tab) after++
        return closesGeneric(input.peek(after))
      }
    } else if (!isTypeChar(ch)) {
      return false
    }
  }
  return false
}

/// What may follow a list of type arguments and may not follow a comparison.
///
/// Every one of these is punctuation or the end of the line. A name is the one
/// thing deliberately left out, because `a < b && c > d` closes its angle on a
/// name and is two comparisons rather than a generic call.
function closesGeneric(ch: number) {
  return (
    ch == Ch.ParenL || ch == Ch.BraceL || ch == Ch.Dot || ch == Ch.Quest ||
    ch == Ch.Comma || ch == Ch.ParenR || ch == Ch.BracketR || ch == Ch.Colon ||
    ch == Ch.Semicolon || ch == Ch.Eq || ch == Ch.Amp || ch == Ch.Bar ||
    ch == Ch.Gt || ch == Ch.Newline || ch == Ch.Return || ch == Ch.EOF
  )
}

/// What may stand inside a list of type arguments: names, dots, commas, stars,
/// question marks, brackets and the annotations Kotlin allows on a type.
function isTypeChar(ch: number) {
  return (
    isIdentifierChar(ch) ||
    ch == Ch.Space ||
    ch == Ch.Tab ||
    ch == Ch.Comma ||
    ch == Ch.Dot ||
    ch == Ch.Colon ||
    ch == Ch.Quest ||
    ch == Ch.Star ||
    ch == Ch.At ||
    ch == Ch.Amp ||
    ch == Ch.ParenL ||
    ch == Ch.ParenR ||
    ch == Ch.BracketL ||
    ch == Ch.BracketR
  )
}

// ── Names ─────────────────────────────────────────────────────────────────────

// Kotlin's style guide spells a type `Foo`, a constant `FOO_BAR` and everything
// else `foo`, and a word is sorted into one of the three by reading it to the
// end.
//
// It has to be read to the end. Two token rules that both match at one place
// are settled by Lezer on their declared precedence rather than on how much
// they matched, and `FOO_BAR` and `SQLException` open alike: a rule preferring
// the constant cuts the second word at `SQLE`, and one preferring the type
// never finds a constant anywhere. Here the word is taken whole and sorted
// afterwards, which is a thing only a tokenizer can do.
//
// A lone capital is a type rather than a constant, because that is how a type
// parameter is spelled, and `T` outnumbers every one letter constant ever
// written.
export const names = new ExternalTokenizer((input: InputStream) => {
  if (input.next == Ch.Backtick) {
    let length = 1
    while (input.peek(length) != Ch.Backtick && input.peek(length) != Ch.Newline &&
           input.peek(length) != Ch.EOF) length++
    if (input.peek(length) != Ch.Backtick || length == 1) return
    input.advance(length + 1)
    return input.acceptToken(backtickIdentifier)
  }

  if (!isIdentifierStart(input.next)) return
  const upper = input.next >= Ch.UpperA && input.next <= Ch.UpperZ
  let length = 0,
    lower = false
  for (;;) {
    const ch = input.peek(length)
    if (!isIdentifierChar(ch)) break
    if (ch >= Ch.LowerA && ch <= Ch.LowerZ) lower = true
    length++
  }
  input.advance(length)
  if (!upper) return input.acceptToken(identifier)
  input.acceptToken(lower || length == 1 ? capitalIdentifier : constantIdentifier)
})

// ── Comments ──────────────────────────────────────────────────────────────────

// `/* /* */ */` is one comment in Kotlin, which is a thing a regular token
// cannot say: it has to count. A second star opens documentation, which the
// compiler reads and a theme shows differently from the note somebody left
// about a workaround, and `/**/` is an empty comment rather than the start of
// an unterminated doc one.
export const comments = new ExternalTokenizer((input: InputStream) => {
  if (input.next != Ch.Slash || input.peek(1) != Ch.Star) return
  input.advance(2)
  const doc = input.peek(0) == Ch.Star && input.peek(1) != Ch.Slash
  for (let depth = 1; depth > 0; ) {
    const ch = input.peek(0)
    if (ch == Ch.EOF) break
    if (ch == Ch.Slash && input.peek(1) == Ch.Star) {
      input.advance(2)
      depth++
    } else if (ch == Ch.Star && input.peek(1) == Ch.Slash) {
      input.advance(2)
      depth--
    } else {
      input.advance()
    }
  }
  input.acceptToken(doc ? DocComment : BlockComment)
})

// ── Strings ───────────────────────────────────────────────────────────────────

// Kotlin writes a string two ways and they disagree about everything but the
// holes.
//
// | Written | Ends on | Escapes | Holes |
// | --- | --- | --- | --- |
// | `"a"` | a quote, or the line | `\n`, `\uXXXX` | `$name` and `${expr}` |
// | `"""a"""` | three quotes, over any number of lines | none | `$name` and `${expr}` |
//
// Each is cut into a start, its content, its holes and an end, so the grammar
// can parse the expressions between the pieces. Which of the two is being read
// is asked of the parser rather than remembered here: the content tokens are
// only shiftable inside their own kind of string, so `canShift` says where the
// tokenizer stands. That is also what makes `"a ${b("c")} d"` work, because
// inside the hole neither content token can be shifted and the quote starts a
// string of its own.
//
// Declared as a fallback tokenizer, which is what lets it run at all: Lezer
// stops at the first tokenizer that reads something the parser can use, and
// inside a string, where a run of letters looks like an identifier to anything
// that does not know better, the grammar's own tokenizer always reads
// something.
export const strings = new ExternalTokenizer((input: InputStream, stack: Stack) => {
  if (stack.canShift(StringContent)) return readQuoted(input)
  if (stack.canShift(RawContent)) return readRaw(input)

  if (input.next == Ch.Dollar) return readDollarString(input)

  if (input.next == Ch.Quote) {
    if (input.peek(1) == Ch.Quote && input.peek(2) == Ch.Quote) {
      input.advance(3)
      return input.acceptToken(RawStart)
    }
    input.advance()
    input.acceptToken(StringStart)
  }
}, {fallback: true})

/// `$$"a $b c"`, where two dollars open a hole and one is a dollar.
///
/// Kotlin 2.2 lets a string say how many dollars it takes to interpolate,
/// which is how a string full of `$` writes itself without escaping any of
/// them. Read whole and left uncut, because what is inside one is a shell
/// script, a JSON path or a Spring placeholder, and not Kotlin.
function readDollarString(input: InputStream) {
  let dollars = 0
  while (input.peek(dollars) == Ch.Dollar) dollars++
  if (input.peek(dollars) != Ch.Quote) return

  const raw = input.peek(dollars + 1) == Ch.Quote && input.peek(dollars + 2) == Ch.Quote
  input.advance(dollars + (raw ? 3 : 1))
  for (;;) {
    if (input.next == Ch.EOF) break
    if (!raw && input.next == Ch.Newline) break
    if (!raw && input.next == 92 /* backslash */) {
      input.advance(2)
      continue
    }
    if (input.next == Ch.Quote) {
      if (!raw) {
        input.advance()
        break
      }
      const run = quoteRun(input)
      input.advance(run)
      if (run >= 3) break
      continue
    }
    input.advance()
  }
  input.acceptToken(DollarString)
}

/// A hole, where one has been opened at the cursor: `${` opens one holding an
/// expression, and `$name` is the short way to write the commonest expression
/// there is. Returns whether it read anything.
function readHole(input: InputStream) {
  if (input.next != Ch.Dollar) return false
  if (input.peek(1) == Ch.BraceL) {
    input.advance(2)
    input.acceptToken(TemplateOpen)
    return true
  }
  if (isIdentifierStart(input.peek(1))) {
    let length = 1
    while (isIdentifierChar(input.peek(length))) length++
    input.advance(length)
    input.acceptToken(TemplateVar)
    return true
  }
  return false
}

/// One step through a quoted string: the closing quote, an escape, a hole, or
/// the run of ordinary characters up to whichever of those comes first.
function readQuoted(input: InputStream) {
  if (input.next == Ch.Quote) {
    input.advance()
    return input.acceptToken(StringEnd)
  }
  if (input.next == 92 /* backslash */) return readEscape(input)
  if (readHole(input)) return
  // A quoted string cannot hold a line break. Ending it at one keeps an
  // unterminated string from colouring the rest of the file.
  if (input.next == Ch.Newline || input.next == Ch.EOF) return input.acceptToken(StringEnd)

  let read = 0
  while (input.next != Ch.EOF && input.next != Ch.Quote && input.next != 92 &&
         input.next != Ch.Newline) {
    if (input.next == Ch.Dollar && startsHole(input)) break
    input.advance()
    read++
  }
  if (read) input.acceptToken(StringContent)
}

/// One step through a raw string. It ends on three quotes, and where more than
/// three stand together the last three are the ones that close it, so a run is
/// counted rather than matched.
function readRaw(input: InputStream) {
  const run = quoteRun(input)
  if (run >= 3) {
    if (run > 3) {
      input.advance(run - 3)
      return input.acceptToken(RawContent)
    }
    input.advance(3)
    return input.acceptToken(RawEnd)
  }
  if (readHole(input)) return
  if (input.next == Ch.EOF) return input.acceptToken(RawEnd)

  let read = 0
  while (input.next != Ch.EOF) {
    if (input.next == Ch.Quote) {
      const ahead = quoteRun(input)
      if (ahead >= 3) break
      input.advance(ahead)
      read += ahead
      continue
    }
    if (input.next == Ch.Dollar && startsHole(input)) break
    input.advance()
    read++
  }
  if (read) input.acceptToken(RawContent)
}

function quoteRun(input: InputStream) {
  let run = 0
  while (input.peek(run) == Ch.Quote) run++
  return run
}

function startsHole(input: InputStream) {
  const after = input.peek(1)
  return after == Ch.BraceL || isIdentifierStart(after)
}

/// `\n`, `\$`, and the `\uXXXX` that runs on for four more characters.
function readEscape(input: InputStream) {
  input.advance()
  const kind = input.next
  if (kind == Ch.EOF || kind == Ch.Newline) return
  input.advance()
  if (kind == Ch.LowerU) {
    for (let read = 0; read < 4 && isHex(input.next); read++) input.advance()
  }
  input.acceptToken(Escape)
}

function isHex(ch: number) {
  return (ch >= 48 && ch <= 57) || (ch >= 97 && ch <= 102) || (ch >= 65 && ch <= 70)
}
