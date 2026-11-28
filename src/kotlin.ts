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
import {kotlinCompletion, localCompletionSource, snippets} from "./complete"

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

/// Kotlin language support, with completion for keywords, snippets, the
/// standard library and the names declared in the file.
export function kotlin() {
  return new LanguageSupport(kotlinLanguage, [
    kotlinLanguage.data.of({autocomplete: kotlinCompletion}),
    kotlinLanguage.data.of({autocomplete: localCompletionSource})
  ])
}

export {parser, kotlinCompletion, localCompletionSource, snippets}
