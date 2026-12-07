import { distinctUntilChanged, map, Observable } from 'rxjs'

// 依 categoryIndex 整理的類別清單（所有 series 共用）。
// series、multivariate 模型不補空資料，第一個 series 不一定含有所有類別，
// 因此類別軸、縮放、輔助線等需要「全部類別」的地方，一律以 categoryIndex 從所有 series 整理

export interface CategoryListItem {
  /** 類別名稱 */
  label: string
  /** 類別為時間（encoding.category.type 'time'）時的時間（epoch 毫秒），否則為 null */
  time: number | null
}

interface CategoryDatum {
  category: string
  categoryIndex: number
  categoryTime?: number | null
}

/** 依 categoryIndex 整理所有 series 的類別；沒有任何資料的索引（理論上不會發生）以空字串補上 */
export function createCategoryList (data: CategoryDatum[][]): CategoryListItem[] {
  const list: CategoryListItem[] = []
  data.forEach(series => series.forEach(datum => {
    const index = datum.categoryIndex
    if (index >= 0 && !list[index]) {
      list[index] = { label: datum.category, time: datum.categoryTime ?? null }
    }
  }))
  for (let i = 0; i < list.length; i++) {
    if (!list[i]) {
      list[i] = { label: '', time: null }
    }
  }
  return list
}

const isSameCategoryList = (a: CategoryListItem[], b: CategoryListItem[]) =>
  a.length === b.length && a.every((item, i) => item.label === b[i].label && item.time === b[i].time)

export function categoryListObservable (computedData$: Observable<CategoryDatum[][]>): Observable<CategoryListItem[]> {
  return computedData$.pipe(
    map(data => createCategoryList(data)),
    distinctUntilChanged(isSameCategoryList)
  )
}

/**
 * 給 BaseCategoryAxis 使用的類別資料：一個 series、依 categoryIndex 排列所有類別
 * （BaseCategoryAxis 以第一個 series 的陣列位置當作類別索引，grid 模型以外的資料需先轉換）
 */
export function createCategoryAxisData (categoryList: CategoryListItem[]) {
  return [categoryList.map((item, index) => ({
    id: `category-${index}`,
    index,
    seq: index,
    modelType: 'grid' as const,
    name: item.label,
    data: null as any,
    value: null as number | null,
    color: '',
    visible: true,
    series: '',
    seriesIndex: 0,
    category: item.label,
    categoryIndex: index,
    categoryTime: item.time
  }))]
}
