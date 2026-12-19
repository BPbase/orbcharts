import type {
  ColorType,
  ValidatorResult,
  ValidatorType,
  ValidatorOption,
  ValidatorTypeRule,
  ValidatorCustomRule,
  ValidatorOptionRule,
  ValidatorRules
} from '../types'
import { isFunction, isPlainObject } from './commonUtils'

function getInvalidProperty<T> (data: T, rules: Partial<ValidatorRules<T>>) {
  // "toBeTypes" 的測試
  const testType: {[key in ValidatorType]: (value: any) => boolean} = {
    string: (value: any) => typeof value === 'string',
    number: (value: any) => typeof value === 'number',
    boolean: (value: any) => typeof value === 'boolean',
    object: (value: any) => isPlainObject(value), // 嚴格判斷是否為純物件
    'object[]': (value: any) => Array.isArray(value) && value.every((v: any) => isPlainObject(v)),
    'string[]': (value: any) => Array.isArray(value) && value.every((v: any) => typeof v === 'string'),
    'number[]': (value: any) => Array.isArray(value) && value.every((v: any) => typeof v === 'number'),
    Function: (value: any) => isFunction(value),
    null: (value: any) => value === null,
    undefined: (value: any) => value === undefined
  }
  // "toBeOption" 的測試
  const testOption: {[key in ValidatorOption]: (value: any) => boolean} = {
    ColorType: (value: ColorType) => {
      return value === 'none'
        || value === 'data'
        || value === 'primary'
        || value === 'secondary'
        || value === 'dataContrast'
        || value === 'background'
        || value === 'positive'
        || value === 'negative'
    },
  }

  if (data == null) throw new TypeError('Cannot convert undefined or null to object')
  const failProperty = Object.keys(data).find((columnName: string) => {
    // 有定義規則
    const rule = rules[columnName as keyof T]
    if (rule) {
      const value = data[columnName as keyof T]
      // 明確傳入 undefined 視同「未提供該欄位」，不做驗證。
      // 常見於呼叫端用 spread/條件式建構 options（例如
      // `{ ...base, encoding: hasEncoding ? {...} : undefined }`），
      // Object.keys() 仍會列出該屬性名稱，若不特別排除，這裡會誤判成
      // "型別錯誤" 而不是 "沒有提供"（目前程式碼裡沒有任何規則真的需要
      // 用 toBeTypes: ['undefined'] 去要求欄位必須是 undefined，所以一律
      // 跳過是安全的）。
      if (value === undefined) {
        return false
      }
      // 測試 "toBeTypes"
      if ((rule as ValidatorTypeRule).toBeTypes) {
        const toBeTypes = (rule as ValidatorTypeRule).toBeTypes
        const isCorrect = toBeTypes.some((toBeType) => testType[toBeType](value))
        if (isCorrect === false) {
          return true
        }
      }
      // 測試 "toBe"
      else if ((rule as ValidatorCustomRule).toBe) {
        const { toBe, test } = rule as ValidatorCustomRule
        const isCorrect = test(value)
        if (isCorrect === false) {
          return true
        }
      }
      // 測試 "toBeOption"
      else if ((rule as ValidatorOptionRule).toBeOption) {
        const toBeOption = (rule as ValidatorOptionRule).toBeOption
        const isCorrect = testOption[toBeOption](value)
        if (isCorrect === false) {
          return true
        }
      }
    }
    return false
  })

  return failProperty
}

export function validateObject<T> (data: T, rules: Partial<ValidatorRules<T>>): ValidatorResult {
  // if (data === undefined || data === null) {
  //   // orbcharts所有的options都是允許空值的
  //   return {
  //     status: 'success',
  //     columnName: '',
  //     expectToBe: '',
  //   }
  // }
  const invalidProperty = getInvalidProperty(data, rules)
  if (invalidProperty) {
    const rule = rules[invalidProperty as keyof T]
    const expectToBe = (rule as ValidatorTypeRule).toBeTypes
      ? (rule as ValidatorTypeRule).toBeTypes.join(' | ')
      : (rule as ValidatorCustomRule).toBe
        ? (rule as ValidatorCustomRule).toBe
        : (rule as ValidatorOptionRule).toBeOption
          ? (rule as ValidatorOptionRule).toBeOption
          : ''

    return {
      status: 'error',
      // message: createValidatorErrorMessage({
      //   columnName: failProperty,
      //   expect,
      //   from
      // })
      columnName: invalidProperty as string,
      expectToBe: expectToBe,
    }
  } else {
    return {
      status: 'success',
      columnName: '',
      expectToBe: '',
    }
  }
}