// The grammar tests prove the tree is right. These prove the things a tree is
// for: that the highlighter attaches tags to it, that the indenter knows where
// a body sits, and that a body folds. A styleTags entry naming a node that does
// not exist is the classic silent failure here, so it is worth a test that
// looks at the classes rather than at the tree.

import {test} from "node:test"
import assert from "node:assert"
import {kotlin, kotlinLanguage} from "../dist/index.js"
import {highlightTree, tagHighlighter, tags as t} from "@lezer/highlight"
import {EditorState} from "@codemirror/state"
import {getIndentation, foldable} from "@codemirror/language"

const probe = tagHighlighter([
  {tag: t.controlKeyword, class: "controlKeyword"},
  {tag: t.definitionKeyword, class: "definitionKeyword"},
  {tag: t.modifier, class: "modifier"},
  {tag: t.operatorKeyword, class: "operatorKeyword"},
  {tag: t.self, class: "self"},
  {tag: t.string, class: "string"},
  {tag: t.escape, class: "escape"},
  {tag: t.special(t.variableName), class: "templateVar"},
  {tag: t.special(t.brace), class: "interpolation"},
  {tag: t.integer, class: "number"},
  {tag: t.float, class: "number"},
  {tag: t.character, class: "character"},
  {tag: t.bool, class: "bool"},
  {tag: t.null, class: "null"},
  {tag: t.lineComment, class: "comment"},
  {tag: t.blockComment, class: "comment"},
  {tag: t.docComment, class: "docComment"},
  {tag: t.processingInstruction, class: "shebang"},
  {tag: t.meta, class: "meta"},
  {tag: t.special(t.propertyName), class: "annotationName"},
  {tag: t.definition(t.className), class: "classDefinition"},
  {tag: t.definition(t.typeName), class: "typeDefinition"},
  {tag: t.definition(t.function(t.variableName)), class: "functionDefinition"},
  {tag: t.definition(t.variableName), class: "definition"},
  {tag: t.function(t.variableName), class: "functionCall"},
  {tag: t.function(t.propertyName), class: "methodCall"},
  {tag: t.namespace, class: "namespace"},
  {tag: t.typeName, class: "typeName"},
  {tag: t.constant(t.variableName), class: "constant"},
  {tag: t.propertyName, class: "propertyName"},
  {tag: t.labelName, class: "labelName"},
  {tag: t.variableName, class: "variableName"},
  {tag: t.definitionOperator, class: "assign"},
  {tag: t.arithmeticOperator, class: "arithmetic"},
  {tag: t.compareOperator, class: "compare"},
  {tag: t.logicOperator, class: "logic"},
  {tag: t.updateOperator, class: "update"},
  {tag: t.angleBracket, class: "angleBracket"},
  {tag: t.derefOperator, class: "deref"},
  {tag: t.operator, class: "operator"}
])

function classesFor(code: string) {
  const tree = kotlinLanguage.parser.parse(code)
  const found: Array<[string, string]> = []
  highlightTree(tree, probe, (from, to, classes) => found.push([code.slice(from, to), classes]))
  return found
}

function has(code: string, text: string, cls: string, nth = 0) {
  const found = classesFor(code)
  const hit = found.filter(([slice]) => slice === text)[nth]
  assert.ok(hit, `nothing highlighted for ${JSON.stringify(text)} in ${JSON.stringify(code)}`)
  assert.equal(hit![1], cls, `${JSON.stringify(text)} in ${JSON.stringify(code)}`)
}

test("keywords are told apart by what they do", () => {
  has("class A", "class", "definitionKeyword")
  has("fun f() { if (x) return }", "if", "controlKeyword")
  has("private val x = 1", "private", "modifier")
  has("val b = x is Int", "is", "operatorKeyword")
  has("class A { fun f() = this }", "this", "self")
})

test("a declared name is coloured as a definition", () => {
  has("class Greeter", "Greeter", "classDefinition")
  has("object Registry", "Registry", "classDefinition")
  has("fun greet() { }", "greet", "functionDefinition")
  has("fun f(n: Int) { }", "n", "definition")
  has("fun f() { val total = 0 }", "total", "definition")
  has("typealias Handler = Int", "Handler", "typeDefinition")
  has("enum class S { HEARTS }", "HEARTS", "typeDefinition")
  has("fun <T> f() { }", "T", "typeDefinition")
})

test("a type is coloured as a type wherever it stands", () => {
  has("val s: String = x", "String", "typeName")
  has("val xs: List<Int> = x", "List", "typeName")
  has("class A : Base()", "Base", "typeName")
  has("fun String.shout() { }", "String", "typeName")
})

test("casing decides what a bare name is", () => {
  has("val a = value", "value", "variableName")
  has("val a = Value", "Value", "typeName")
  has("val a = MAX_SIZE", "MAX_SIZE", "constant")
  has("package com.codincod", "com", "namespace")
  has("import kotlin.math", "kotlin", "namespace")
})

test("a call is coloured as a call", () => {
  has("fun f() { run() }", "run", "functionCall")
  has("fun f() { x.run() }", "run", "methodCall")
  has("fun f() { val n = x.count }", "count", "propertyName")
  has("fun f() { xs.map(::square) }", "square", "functionCall")
})

test("every kind of string is a string", () => {
  has('val s = "hi"', '"hi"', "string")
  has('val s = """raw"""', '"""raw"""', "string")
  has('val s = "a\\nb"', "\\n", "escape")
  has('val s = "hi $name"', "$name", "templateVar")
  has('val s = "n: ${n + 1}"', "${", "interpolation")
})

test("a comment says which kind it is", () => {
  has("// note\nval a = 1", "// note", "comment")
  has("/* note */\nval a = 1", "/* note */", "comment")
  has("/** note */\nval a = 1", "/** note */", "docComment")
  has("#!/usr/bin/env kotlin\nval a = 1", "#!/usr/bin/env kotlin", "shebang")
})

test("an annotation and a label are marked as such", () => {
  has("@Deprecated\nclass A", "Deprecated", "annotationName")
  has("fun f() { loop@ for (x in xs) { } }", "loop@", "labelName")
  has("fun f() { g(name = 1) }", "name", "labelName")
})

test("literals", () => {
  has("val n = 42", "42", "number")
  has("val d = 1.5e3", "1.5e3", "number")
  has("val c = 'x'", "'x'", "character")
  has("val b = true", "true", "bool")
  has("val n = null", "null", "null")
  has("val f = a!!", "!!", "operator")
})

function indentAfter(code: string) {
  const state = EditorState.create({doc: code, extensions: [kotlin()]})
  return getIndentation(state, code.length)
}

// The unit is the editor's, and two spaces is what CodeMirror hands a language
// that has not been told otherwise.
test("a body indents by one unit", () => {
  assert.equal(indentAfter("class A {\n"), 2)
  assert.equal(indentAfter("class A {\n  fun f() {\n"), 4)
  assert.equal(indentAfter("fun f() {\n  xs.forEach {\n"), 4)
})

test("a when body indents its entries", () => {
  const code = "fun f() {\n  when (x) {\n    1 -> a()\n"
  const state = EditorState.create({doc: code, extensions: [kotlin()]})
  assert.equal(getIndentation(state, code.indexOf("1 ->")), 4)
  assert.equal(indentAfter(code), 4)
})

test("a block folds", () => {
  const code = "class A {\n  fun f() {\n    run()\n  }\n}\n"
  const state = EditorState.create({doc: code, extensions: [kotlin()]})
  const range = foldable(state, 0, code.indexOf("\n"))
  assert.ok(range, "the class body did not fold")
  assert.ok(code.slice(range!.from, range!.to).includes("fun f()"))
})

test("the language knows how to comment out a line", () => {
  const state = EditorState.create({doc: "val a = 1", extensions: [kotlin()]})
  const data = state.languageDataAt<{line: string}>("commentTokens", 0)[0]
  assert.equal(data.line, "//")
})
