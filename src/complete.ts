import {NodeWeakMap, SyntaxNode, SyntaxNodeRef, IterMode} from "@lezer/common"
import {Text} from "@codemirror/state"
import {syntaxTree} from "@codemirror/language"
import {
  Completion,
  CompletionContext,
  CompletionResult,
  CompletionSource,
  completeFromList,
  ifNotIn,
  snippetCompletion as snip
} from "@codemirror/autocomplete"
import {completeWords} from "./complete-words"
import {onlyAtCursor} from "./typed-word"

/// Snippets for the constructs a Kotlin file is mostly made of.
export const snippets: readonly Completion[] = [
  snip("fun ${name}(${params}): ${Unit} {\n\t${}\n}", {
    label: "fun",
    detail: "function",
    type: "keyword"
  }),
  snip("fun ${name}(${params}) = ${value}", {
    label: "fun",
    detail: "expression function",
    type: "keyword"
  }),
  snip("val ${name} = ${value}", {
    label: "val",
    detail: "declaration",
    type: "keyword"
  }),
  snip("var ${name} = ${value}", {
    label: "var",
    detail: "declaration",
    type: "keyword"
  }),
  snip("class ${Name}(${params}) {\n\t${}\n}", {
    label: "class",
    detail: "definition",
    type: "keyword"
  }),
  snip("data class ${Name}(val ${property}: ${Type})", {
    label: "data class",
    detail: "definition",
    type: "keyword"
  }),
  snip("enum class ${Name} {\n\t${}\n}", {
    label: "enum class",
    detail: "definition",
    type: "keyword"
  }),
  snip("sealed class ${Name} {\n\t${}\n}", {
    label: "sealed class",
    detail: "definition",
    type: "keyword"
  }),
  snip("interface ${Name} {\n\t${}\n}", {
    label: "interface",
    detail: "definition",
    type: "keyword"
  }),
  snip("object ${Name} {\n\t${}\n}", {
    label: "object",
    detail: "definition",
    type: "keyword"
  }),
  snip("if (${}) {\n\t${}\n}", {
    label: "if",
    detail: "block",
    type: "keyword"
  }),
  snip("if (${}) {\n\t${}\n} else {\n\t${}\n}", {
    label: "if",
    detail: "/ else block",
    type: "keyword"
  }),
  snip("when (${subject}) {\n\t${value} -> ${}\n\telse -> ${}\n}", {
    label: "when",
    detail: "with subject",
    type: "keyword"
  }),
  snip("when {\n\t${condition} -> ${}\n\telse -> ${}\n}", {
    label: "when",
    detail: "conditions",
    type: "keyword"
  }),
  snip("for (${item} in ${items}) {\n\t${}\n}", {
    label: "for",
    detail: "loop",
    type: "keyword"
  }),
  snip("for (${i} in 0 until ${n}) {\n\t${}\n}", {
    label: "for",
    detail: "range",
    type: "keyword"
  }),
  snip("while (${}) {\n\t${}\n}", {
    label: "while",
    detail: "loop",
    type: "keyword"
  }),
  snip("do {\n\t${}\n} while (${})", {
    label: "do",
    detail: "loop",
    type: "keyword"
  }),
  snip("try {\n\t${}\n} catch (${e}: ${Exception}) {\n\t${}\n}", {
    label: "try",
    detail: "/ catch block",
    type: "keyword"
  })
]

const keywords = (
  "as break class continue do else false for fun if in interface is null object " +
  "package return super this throw true try typealias val var when while " +
  "by catch constructor delegate dynamic field file finally get import init " +
  "param property receiver set setparam value where " +
  "abstract actual annotation companion const crossinline data enum expect " +
  "external final infix inline inner internal lateinit noinline open operator " +
  "out override private protected public reified sealed suspend tailrec vararg"
)
  .split(" ")
  .map(label => ({label, type: "keyword"}))

// The corner of the standard library somebody reaches for without looking it
// up, which is the half worth proposing.
const types = [
  "Any", "Nothing", "Unit", "Boolean", "Byte", "Short", "Int", "Long", "Float",
  "Double", "Char", "String", "CharSequence", "Number", "Array", "IntArray",
  "List", "MutableList", "Set", "MutableSet", "Map", "MutableMap", "Collection",
  "Iterable", "Sequence", "Pair", "Triple", "Result", "Comparable", "Regex",
  "Throwable", "Exception", "RuntimeException", "IllegalArgumentException",
  "IllegalStateException", "StringBuilder", "Lazy", "Deferred", "Job", "Flow",
  "CoroutineScope", "Duration", "Enum", "Function", "Runnable", "AutoCloseable"
].map(label => ({label, type: "type"}))

// Functions called on their own, with nothing in front of them.
const globals = [
  "println", "print", "readLine", "listOf", "mutableListOf", "arrayOf",
  "setOf", "mutableSetOf", "mapOf", "mutableMapOf", "emptyList", "emptyMap",
  "emptySet", "buildList", "buildString", "buildMap", "intArrayOf", "sequence",
  "generateSequence", "maxOf", "minOf", "require", "requireNotNull", "check",
  "checkNotNull", "error", "lazy", "repeat", "run", "with", "runCatching",
  "launch", "async", "withContext", "delay", "coroutineScope", "flowOf", "TODO"
].map(label => ({label, type: "function"}))

// Functions called on a value, after a `.` or `?.`.
const members = [
  "let", "run", "apply", "also", "takeIf", "takeUnless", "map", "mapNotNull",
  "mapIndexed", "filter", "filterNot", "filterNotNull", "filterIsInstance",
  "flatMap", "flatten", "forEach", "forEachIndexed", "fold", "reduce", "sum",
  "sumOf", "count", "first", "firstOrNull", "last", "lastOrNull", "single",
  "any", "all", "none", "find", "indexOf", "contains", "sorted", "sortedBy",
  "sortedDescending", "sortedByDescending", "sortedWith", "maxOrNull",
  "minOrNull", "maxBy", "minBy", "maxOf", "minOf", "groupBy", "groupingBy",
  "eachCount", "associate", "associateBy", "associateWith", "partition",
  "distinct", "joinToString", "zip", "zipWithNext", "chunked", "windowed",
  "take", "takeWhile", "drop", "dropWhile", "reversed", "withIndex", "indices",
  "size", "length", "keys", "values", "entries", "getOrDefault", "getOrElse",
  "getOrPut", "toList", "toMutableList", "toSet", "toMap", "toTypedArray",
  "toCharArray", "toString", "toInt", "toIntOrNull", "toLong", "toDouble",
  "toChar", "digitToInt", "isDigit", "isLetter", "isWhitespace", "isUpperCase",
  "isLowerCase", "uppercase", "lowercase", "trim", "split", "replace",
  "startsWith", "endsWith", "substring", "padStart", "padEnd", "repeat",
  "isEmpty", "isNotEmpty", "isBlank", "isNotBlank", "isNullOrEmpty",
  "isNullOrBlank", "add", "addAll", "remove", "removeAt", "clear", "put",
  "await", "collect"
].map(label => ({label, type: "method"}))

// Nothing is proposed inside these: a string's text and a comment are prose,
// and a name being declared is a new name.
const dontComplete = [
  "StringContent", "RawContent", "StringStart", "StringEnd", "RawStart",
  "RawEnd", "Escape", "CharacterLiteral", "LineComment", "BlockComment",
  "DocComment", "Shebang", "Definition", "Label", "ReturnLabel",
  "PackageName", "IntegerLiteral", "FloatLiteral"
]

function isMember(context: CompletionContext) {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1)
  if (inner.name == "." || inner.name == "?.") return true
  return inner.name == "PropertyName" && inner.parent?.name == "MemberAccess"
}

const memberSource = completeFromList(members)
const globalSource = completeWords([...snippets, ...keywords, ...types, ...globals])

/// Completion for Kotlin's keywords, snippets and the parts of the standard
/// library that are reached for most. After a `.` it offers only the functions
/// called on a value.
export const kotlinCompletion: CompletionSource = ifNotIn(dontComplete, context =>
  isMember(context) ? memberSource(context) : globalSource(context)
)

// The nodes that open a scope. Names declared in one are visible inside it and
// nowhere else.
const ScopeNodes = new Set([
  "SourceFile", "ClassDeclaration", "ClassBody", "ObjectDeclaration",
  "ObjectLiteral", "FunctionDeclaration", "SecondaryConstructor", "Setter",
  "Block", "Lambda", "ForStatement", "CatchBlock", "WhenExpression"
])

// In these scopes a local is visible only below the line that declares it.
// In a file or a class body the order does not matter.
const OrderedScopes = new Set(["Block", "Lambda"])

interface Local {
  completion: Completion
  from: number
}

const cache = new NodeWeakMap<readonly Local[]>()

// The declarations that name something for the scope around them, even though
// they open a scope of their own.
const outwardNames: {[name: string]: string} = {
  __proto__: null as any,
  ClassDeclaration: "class",
  ObjectDeclaration: "class",
  FunctionDeclaration: "function"
}

function typeOfDefinition(def: SyntaxNode) {
  const parent = def.parent?.name
  switch (parent) {
    case "ClassDeclaration":
    case "ObjectDeclaration":
      return "class"
    case "TypeAlias":
    case "TypeParameter":
      return "type"
    case "EnumEntry":
      return "enum"
    case "FunctionDeclaration":
      return def.parent!.parent?.name == "ClassBody" ? "method" : "function"
    case "ImportAlias":
      return "namespace"
  }
  return "variable"
}

function getScope(doc: Text, node: SyntaxNode): readonly Local[] {
  const cached = cache.get(node)
  if (cached) return cached

  const locals: Local[] = []
  const add = (def: SyntaxNodeRef, type: string) => {
    locals.push({
      completion: {label: doc.sliceString(def.from, def.to), type},
      from: def.from
    })
  }

  let top = true
  node.cursor(IterMode.IncludeAnonymous).iterate(child => {
    if (top) {
      top = false
      return
    }
    if (ScopeNodes.has(child.name)) {
      const outward = outwardNames[child.name]
      const name = outward && child.node.getChild("Definition")
      if (name) add(name, typeOfDefinition(name))
      return false
    }
    if (child.name == "Definition") {
      add(child, typeOfDefinition(child.node))
      return false
    }
    // `import kotlin.math.abs` brings `abs` into the file.
    if (child.name == "ImportHeader") {
      const alias = child.node.getChild("ImportAlias")
      if (alias) {
        const def = alias.getChild("Definition")
        if (def) add(def, "namespace")
      } else {
        const last = child.node.lastChild
        if (last && (last.name == "PackageName" || last.name == "TypeName"))
          add(last, last.name == "TypeName" ? "class" : "function")
      }
      return false
    }
    // Large nodes keep their own cache, so a long file is walked once.
    if (!child.name && child.to - child.from > 8192) {
      for (const local of getScope(doc, child.node)) locals.push(local)
      return false
    }
    return undefined
  })

  // A lambda that names no parameters has one called `it`.
  if (node.name == "Lambda" && !node.getChild("LambdaParameters") && !node.getChild("->"))
    locals.push({completion: {label: "it", type: "variable"}, from: node.from})

  cache.set(node, locals)
  return locals
}

const Identifier = /^[\w$\xa1-￿][\w$\d\xa1-￿]*$/

/// Completion for the names declared in the file. A name is offered where it
/// is in scope: a parameter inside its function, a local below its
/// declaration, and a member anywhere in its class.
export const localCompletionSource: CompletionSource = (
  context: CompletionContext
): CompletionResult | null => {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1)
  if (dontComplete.indexOf(inner.name) > -1) return null
  if (isMember(context)) return null
  const isWord = inner.to - inner.from < 20 &&
    Identifier.test(context.state.sliceDoc(inner.from, inner.to))
  if (!isWord && !context.explicit) return null

  const seen = new Set<string>()
  const options: Completion[] = []
  for (let pos: SyntaxNode | null = inner; pos; pos = pos.parent) {
    if (!ScopeNodes.has(pos.name)) continue
    const ordered = OrderedScopes.has(pos.name)
    for (const local of getScope(context.state.doc, pos)) {
      if (ordered && local.from >= inner.from) continue
      if (seen.has(local.completion.label) || onlyAtCursor(context, local.completion.label)) continue
      seen.add(local.completion.label)
      options.push(local.completion)
    }
  }
  return {
    options,
    from: isWord ? inner.from : context.pos,
    validFor: Identifier
  }
}
