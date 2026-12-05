import type { LineCurve, AreaCurve } from '../utils/d3Registry'
import type { NumberFormat, DateFormat } from '../types/PluginParams'
import type { ColorType, EventData } from '@orbcharts/core'
import type { Placement } from '../types/Common'
import type { ComputedDatum } from '../types';


// -- base layer params --
export interface BaseBarsParams {
    barWidth: number | 'auto';
    barPadding: number;
    barGroupPadding: number | 'auto';
    barRadius: number | boolean;
}
export interface BaseStackedBarsParams {
    barWidth: number | 'auto';
    barGroupPadding: number | 'auto';
    barRadius: number | boolean;
}
export interface BaseBarsTriangleParams {
    barWidth: number | 'auto';
    barPadding: number;
    barGroupPadding: number | 'auto';
    linearGradientOpacity: [number, number];
}
export interface BaseDotsParams {
    radius: number;
    fillColorType: ColorType;
    strokeColorType: ColorType;
    strokeWidth: number;
    onlyShowHighlighted: boolean;
}
export interface BaseCategoryAxisParams {
    label: string;
    labelOffset: [number, number];
    labelColorType: ColorType;
    axisLineVisible: boolean;
    axisLineColorType: ColorType;
    /** 刻度：'all' 顯示全部、'auto' 空間不足時減少數量、number 指定數量。null 已不建議使用（視同 'auto'） */
    ticks: number | 'auto' | 'all' | null;
    tickFormat: string | ((text: any) => string | d3.NumberValue);
    tickLineVisible: boolean;
    tickPadding: number;
    tickFullLine: boolean;
    tickFullLineDasharray: string;
    tickColorType: ColorType;
    /** 刻度文字旋轉角度；'auto' 為空間不足時自動旋轉 */
    tickTextRotate: number | 'auto';
    tickTextColorType: ColorType;
}
export interface BaseLegendParams {
    placement: Placement;
    padding: number;
    backgroundColorType: ColorType;
    strokeColorType: ColorType;
    textColorType: ColorType;
    gap: number;
    labelList: Array<{
        listRectWidth: number;
        listRectHeight: number;
        listRectRadius: number;
    }>;
}
export interface BaseLineAreasParams {
    lineCurve: AreaCurve;
    linearGradientOpacity: [number, number];
}
export interface BaseLinesParams {
    lineCurve: LineCurve;
    lineWidth: number;
}
export interface BaseOrdinalBubblesParams {
    bubble: {
        sizeAdjust: number;
        arcScaleType: 'area' | 'radius';
        valueLinearOpacity: [number, number];
    };
    itemLabel: {
        padding: number;
        colorType: ColorType;
    };
    rankingAmount: 'auto' | number;
}
export interface BaseRacingBarsParams {
    bar: {
        barWidth: number;
        barPadding: number;
        barRadius: number | boolean;
    };
    rankingAmount: 'auto' | number;
}
export interface BaseRacingLabelsParams {
    barLabel: {
        position: 'inside' | 'outside' | 'none';
        padding: number;
        colorType: ColorType;
    };
    axisLabel: {
        offset: [number, number];
        colorType: ColorType;
    };
}
export interface BaseRacingValueLabelsParams {
    padding: number;
    colorType: ColorType;
    format: string | ((text: d3.NumberValue) => string | d3.NumberValue);
}
export interface BaseTooltipStyle {
    backgroundColor: string;
    backgroundOpacity: number;
    strokeColor: string;
    offset: [number, number];
    padding: number;
    textColor: string;
    textSize: number | string;
    textSizePx: number;
    // seriesColors: string[];
}
export interface BaseTooltipUtils {
    /** @deprecated 請改用 formatNumber（依圖表語系格式化） */
    toCurrency: (num: number | null) => string;
    /** 依圖表語系格式化數字，format 預設 'auto'（寫法同各 Plugin 的數字格式參數） */
    formatNumber: (value: number | null, format?: NumberFormat) => string;
    /** 依圖表語系格式化日期，format 預設 'auto'（寫法同 DateFormat）；無效的日期輸出空字串 */
    formatDate: (date: Date | number | null, format?: DateFormat) => string;
    /** 資料的類別名稱：類別為時間（encoding.category.type 'time'）時依語系顯示日期，否則為原本的類別名稱 */
    formatCategory: (datum: { category?: string, categoryTime?: number | null }, format?: DateFormat) => string;
    measureTextWidth(text: string, size?: number): number;
}
export type BaseTooltipParams = {
    backgroundColorType: ColorType;
    backgroundOpacity: number;
    strokeColorType: ColorType;
    textColorType: ColorType;
    offset: [number, number];
    padding: number;
    renderFn: ((eventData: EventData<any>, context: {
        styles: BaseTooltipStyle;
        utils: BaseTooltipUtils;
        seriesData: ComputedDatum<any>[]
        categoryData: ComputedDatum<any>[]
    }) => string[] | string);
};
export interface BaseValueAxisParams {
    label: string;
    labelOffset: [number, number];
    labelColorType: ColorType;
    axisLineVisible: boolean;
    axisLineColorType: ColorType;
    /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
    ticks: number | 'auto' | null;
    tickFormat: NumberFormat;
    tickLineVisible: boolean;
    tickPadding: number;
    tickFullLine: boolean;
    tickFullLineDasharray: string;
    tickColorType: ColorType;
    tickTextRotate: number;
    tickTextColorType: ColorType;
}
export interface BaseXAxisParams {
    label: string;
    labelOffset: [number, number];
    labelColorType: ColorType;
    axisLineVisible: boolean;
    axisLineColorType: ColorType;
    /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
    ticks: number | 'auto' | null;
    tickFormat: NumberFormat;
    tickLineVisible: boolean;
    tickPadding: number;
    tickFullLine: boolean;
    tickFullLineDasharray: string;
    tickColorType: ColorType;
    tickTextColorType: ColorType;
}
export interface BaseYAxisParams {
    label: string;
    labelOffset: [number, number];
    labelColorType: ColorType;
    axisLineVisible: boolean;
    axisLineColorType: ColorType;
    /** 刻度數量；'auto' 為依空間自動決定（避免文字重疊）。null 已不建議使用（視同 'auto'） */
    ticks: number | 'auto' | null;
    tickFormat: NumberFormat;
    tickLineVisible: boolean;
    tickPadding: number;
    tickFullLine: boolean;
    tickFullLineDasharray: string;
    tickColorType: ColorType;
    tickTextColorType: ColorType;
}
