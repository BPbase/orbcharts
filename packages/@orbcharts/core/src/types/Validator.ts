export type ValidatorType = 'string' | 'number' | 'boolean' | 'object' | 'object[]' | 'string[]' | 'number[]' | 'Function' | 'null' | 'undefined'

export type ValidatorOption = 'ColorType'

// 有使用定義好的型別則不需寫 validate
export interface ValidatorTypeRule {
  toBeTypes: ValidatorType[]
}

// 自訂規則
export interface ValidatorCustomRule {
  toBe: string
  test: (value: any) => boolean
}

// 選項資料型別
export interface ValidatorOptionRule {
  toBeOption: ValidatorOption
}

export type ValidatorRules<T> = {[key in keyof T]: ValidatorTypeRule | ValidatorCustomRule | ValidatorOptionRule}

export interface ValidatorResult {
  status: 'success' | 'warning' | 'error'
  // message: string // warning or error message
  columnName: string,
  expectToBe: string,
}

/** @deprecated 請改用 ValidatorType。 */
export type ToBeTypes = ValidatorType

/** @deprecated 請改用 ValidatorOption。 */
export type ToBeOption = ValidatorOption

/** @deprecated 請改用 ValidatorTypeRule。 */
export type ValidatorRuleToBeTypes = ValidatorTypeRule

/** @deprecated 請改用 ValidatorCustomRule。 */
export type ValidatorRuleToBe = ValidatorCustomRule

/** @deprecated 請改用 ValidatorOptionRule。 */
export type ValidatorRuleToBeOption = ValidatorOptionRule

/** @deprecated 請改用 ValidatorRules。 */
export type ValidatorRule<T> = ValidatorRules<T>
