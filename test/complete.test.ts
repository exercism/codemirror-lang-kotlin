// These tests put the cursor at the `|` in a snippet of code and ask which
// labels the completion offers there.

import {test} from "node:test"
import assert from "node:assert"
import {kotlin, kotlinCompletion, localCompletionSource} from "../dist/index.js"
import {EditorState} from "@codemirror/state"
import {CompletionContext} from "@codemirror/autocomplete"
import type {CompletionResult, CompletionSource} from "@codemirror/autocomplete"

function labels(source: CompletionSource, code: string, explicit = false) {
  const pos = code.indexOf("|")
  const doc = code.slice(0, pos) + code.slice(pos + 1)
  const state = EditorState.create({doc, extensions: [kotlin()]})
  const result = source(new CompletionContext(state, pos, explicit)) as CompletionResult | null
  return result ? result.options.map(o => o.label) : []
}

const local = (code: string, explicit = false) => labels(localCompletionSource, code, explicit)
const global = (code: string) => labels(kotlinCompletion, code)

test("a function's parameters are offered inside it", () => {
  const code = "fun area(width: Int, height: Int): Int {\n  return wi|\n}"
  assert.ok(local(code).includes("width"))
  assert.ok(local(code).includes("height"))
  assert.ok(local(code).includes("area"))
})

test("a parameter is not offered outside its function", () => {
  const code = "fun area(width: Int) = width\nval x = w|"
  assert.ok(!local(code).includes("width"))
  assert.ok(local(code).includes("area"))
})

test("a local is offered below its declaration and not above it", () => {
  assert.ok(local("fun f() {\n  val total = 1\n  t|\n}").includes("total"))
  assert.ok(!local("fun f() {\n  t|\n  val total = 1\n}").includes("total"))
})

test("a class's members and constructor parameters are offered in its body", () => {
  const code = "class Robot(val name: String) {\n  fun greet() = n|\n  val age = 3\n}"
  const found = local(code)
  for (const name of ["name", "greet", "age", "Robot"]) assert.ok(found.includes(name), name)
})

test("top level declarations are offered anywhere in the file", () => {
  const code = "fun main() { h| }\nfun helper() = 1\nclass Shape\nenum class Colour { RED }\ntypealias Grid = List<Int>"
  const found = local(code)
  for (const name of ["helper", "Shape", "Colour", "Grid", "main"]) assert.ok(found.includes(name), name)
  assert.ok(!found.includes("RED"))
})

test("enum entries are offered inside the enum", () => {
  assert.ok(local("enum class Colour { RED, GREEN;\n  fun next() = R| }").includes("RED"))
})

test("loop, catch, lambda and destructured names are offered in their bodies", () => {
  assert.ok(local("fun f() { for (item in xs) { i| } }").includes("item"))
  assert.ok(local("fun f() { try { } catch (error: Exception) { e| } }").includes("error"))
  assert.ok(local("val f = xs.map { word -> w| }").includes("word"))
  assert.ok(local("val f = xs.map { (key, value) -> k| }").includes("key"))
  assert.ok(local("fun f() { val (a, b) = pair\n  a| }").includes("b"))
  assert.ok(!local("fun f() { for (item in xs) { }\n  i| }").includes("item"))
})

test("a lambda without parameters offers it", () => {
  assert.ok(local("val f = xs.map { i| }").includes("it"))
  assert.ok(!local("val f = xs.map { x -> i| }").includes("it"))
})

test("imported names are offered", () => {
  const found = local("import kotlin.math.abs\nimport java.util.Locale as L\nval x = a|")
  assert.ok(found.includes("abs"))
  assert.ok(found.includes("L"))
})

test("nothing local is offered in strings, comments or new names", () => {
  assert.deepEqual(local('fun f(name: String) = "na|"'), [])
  assert.deepEqual(local("fun f(name: String) { // na|\n}"), [])
  assert.deepEqual(local("fun f(name: String) { val na| }"), [])
})

test("a string template offers the names in scope", () => {
  assert.ok(local('fun f(name: String) = "Hi ${na|}"').includes("name"))
})

test("keywords, snippets and standard functions are offered", () => {
  const found = global("fun f() { p| }")
  for (const name of ["println", "fun", "when", "data class", "String", "listOf"])
    assert.ok(found.includes(name), name)
})

test("after a dot only functions called on a value are offered", () => {
  const found = global("fun f() { xs.ma| }")
  assert.ok(found.includes("map"))
  assert.ok(found.includes("joinToString"))
  assert.ok(!found.includes("fun"))
  assert.ok(!found.includes("println"))
  assert.deepEqual(local("fun f(name: String) { xs.na| }"), [])
})

test("keywords are not offered in strings or comments", () => {
  assert.deepEqual(global('val s = "fu|"'), [])
  assert.deepEqual(global("// fu|"), [])
})
