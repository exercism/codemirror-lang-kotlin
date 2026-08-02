import {parser} from "./parser.js"
import {
  LRLanguage,
  LanguageSupport,
  indentNodeProp,
  foldNodeProp,
  foldInside,
  delimitedIndent
} from "@codemirror/language"
import {styleTags, tags as t} from "@lezer/highlight"
import {completeFromList, CompletionSource} from "@codemirror/autocomplete"

const braced = "Block ClassBody Lambda"

const bracketed =
  "ArgumentList FunctionParameters ClassParameters FunctionTypeParameters " +
  "MultiVariable ParenthesizedExpression WhenSubject"

const angled = "TypeArguments TypeParameters"

export const kotlinLanguage = LRLanguage.define({
  name: "kotlin",
  parser: parser.configure({
    props: [
      indentNodeProp.add({
        [braced]: delimitedIndent({closing: "}"}),
        WhenExpression: delimitedIndent({closing: "}", align: false, units: 1}),
        [bracketed]: delimitedIndent({closing: ")"}),
        [angled]: delimitedIndent({closing: ">"}),
        "IndexedAccess CollectionLiteral": delimitedIndent({closing: "]"}),
        BlockComment: () => null
      }),
      foldNodeProp.add({
        [braced]: foldInside,
        WhenExpression: foldInside,
        [angled]: foldInside,
        "ArgumentList FunctionParameters ClassParameters": foldInside,
        "BlockComment DocComment": foldInside
      }),
      styleTags({
        "package import typealias": t.definitionKeyword,
        "class interface object fun val var constructor init": t.definitionKeyword,
        "if else when for while do break continue return": t.controlKeyword,
        "try catch finally throw": t.controlKeyword,
        "public private protected internal": t.modifier,
        "abstract final open override lateinit const sealed data inner": t.modifier,
        "enum annotation value companion inline noinline crossinline": t.modifier,
        "external infix operator suspend tailrec vararg reified": t.modifier,
        "expect actual out get set by where": t.modifier,
        "field property receiver param setparam delegate file": t.modifier,
        "is in as": t.operatorKeyword,
        "NotIs NotIn AsSafe": t.operatorKeyword,
        "this super": t.self,
        LabeledThis: t.self,
        null: t.null,
        Boolean: t.bool,
        DynamicType: t.standard(t.typeName),
        IntegerLiteral: t.integer,
        FloatLiteral: t.float,
        CharacterLiteral: t.character,
        "String RawString DollarString": t.string,
        "StringStart StringEnd RawStart RawEnd": t.string,
        "StringContent RawContent": t.string,
        Escape: t.escape,
        TemplateVar: t.special(t.variableName),
        TemplateOpen: t.special(t.brace),
        "Template/}": t.special(t.brace),
        Shebang: t.processingInstruction,
        LineComment: t.lineComment,
        BlockComment: t.blockComment,
        DocComment: t.docComment,
        "Annotation FileAnnotation": t.meta,
        "AnnotationName!": t.special(t.propertyName),
        TypeName: t.typeName,
        ConstantName: t.constant(t.variableName),
        PackageName: t.namespace,
        "ClassDeclaration/Definition ObjectDeclaration/Definition": t.definition(t.className),
        "TypeAlias/Definition EnumEntry/Definition": t.definition(t.typeName),
        "TypeParameter/Definition": t.definition(t.typeName),
        "FunctionDeclaration/Definition": t.definition(t.function(t.variableName)),
        "FunctionParameter/Definition ClassParameter/Definition": t.definition(t.variableName),
        "SetterParameter/Definition": t.definition(t.variableName),
        Definition: t.definition(t.variableName),
        "Call/Identifier Call/BacktickName": t.function(t.variableName),
        "Call/MemberAccess/PropertyName Call/MemberAccess/BacktickName": t.function(t.propertyName),
        "CallableReference/PropertyName": t.function(t.variableName),
        InfixName: t.function(t.variableName),
        PropertyName: t.propertyName,
        ArgumentName: t.labelName,
        "Label! ReturnLabel!": t.labelName,
        "Identifier BacktickName": t.variableName,
        ArithOp: t.arithmeticOperator,
        LogicOp: t.logicOperator,
        CompareOp: t.compareOperator,
        UpdateOp: t.updateOperator,
        AssignOp: t.definitionOperator,
        "=": t.definitionOperator,
        "->": t.definitionOperator,
        Star: t.arithmeticOperator,
        "TypeArgsStart TypeArgsEnd": t.angleBracket,
        "( )": t.paren,
        "[ ]": t.squareBracket,
        "{ }": t.brace,
        ". ?. ::": t.derefOperator,
        ".. ..<": t.operator,
        "?: ? @": t.operator,
        "NotNullAssert/...": t.operator,
        ", ;": t.separator,
        ":": t.punctuation
      })
    ]
  }),
  languageData: {
    commentTokens: {line: "//", block: {open: "/*", close: "*/"}},
    closeBrackets: {brackets: ["(", "[", "{", "'", '"']},
    indentOnInput: /^\s*[}\])]$/
  }
})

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

const functions = [
  "println", "print", "readLine", "listOf", "mutableListOf", "arrayOf",
  "setOf", "mutableSetOf", "mapOf", "mutableMapOf", "emptyList", "emptyMap",
  "buildList", "buildString", "let", "run", "with", "apply", "also", "takeIf",
  "takeUnless", "map", "mapNotNull", "filter", "filterNotNull", "flatMap",
  "forEach", "fold", "reduce", "sumOf", "count", "first", "firstOrNull",
  "last", "lastOrNull", "any", "all", "none", "find", "sorted", "sortedBy",
  "sortedByDescending", "groupBy", "associate", "associateBy", "distinct",
  "joinToString", "zip", "chunked", "windowed", "take", "drop", "reversed",
  "toList", "toSet", "toMap", "toTypedArray", "toString", "toInt", "toLong",
  "toDouble", "isEmpty", "isNotEmpty", "isNullOrEmpty", "require", "check",
  "error", "lazy", "repeat", "runCatching", "launch", "async", "await",
  "withContext", "delay", "coroutineScope", "flowOf", "collect", "TODO"
].map(label => ({label, type: "function"}))

/// Autocompletion for Kotlin's keywords and the parts of the standard library
/// that are reached for often enough to be worth proposing.
export const kotlinCompletion: CompletionSource = completeFromList([
  ...keywords,
  ...types,
  ...functions
])

/// Kotlin language support, with completion for keywords and the standard
/// library.
export function kotlin() {
  return new LanguageSupport(kotlinLanguage, [
    kotlinLanguage.data.of({autocomplete: kotlinCompletion})
  ])
}

export {parser}
