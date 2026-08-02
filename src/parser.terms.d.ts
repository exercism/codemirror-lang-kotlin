// lezer-generator writes parser.terms.js next to the parser it generates. Only
// the terms the external tokenizers and the context tracker need are declared
// here; the rest of the file is the parser's own business.
export declare const spaces: number
export declare const newline: number
export declare const LineComment: number
export declare const BlockComment: number
export declare const DocComment: number
export declare const insertSemi: number
export declare const noSemi: number
export declare const identifier: number
export declare const capitalIdentifier: number
export declare const constantIdentifier: number
export declare const backtickIdentifier: number
export declare const TypeArgsStart: number
export declare const TypeArgsEnd: number
export declare const LessOp: number
export declare const StringStart: number
export declare const StringContent: number
export declare const StringEnd: number
export declare const RawStart: number
export declare const RawContent: number
export declare const RawEnd: number
export declare const Escape: number
export declare const TemplateVar: number
export declare const TemplateOpen: number
export declare const DollarString: number
