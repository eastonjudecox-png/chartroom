import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type SeriesMarker,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Candle } from '../data/types';
import type { PatternHit } from '../engine/patterns';
import { formatPx, minMoveFor } from './format';

function priceFormat(reference: number) {
  return {
    type: 'custom' as const,
    minMove: minMoveFor(reference),
    formatter: (price: number) => formatPx(price),
  };
}

export class ChartPane {
  private chart: IChartApi | null = null;
  private candles: ISeriesApi<'Candlestick'> | null = null;
  private volume: ISeriesApi<'Histogram'> | null = null;
  private line: ISeriesApi<'Line'> | null = null;
  private host: HTMLElement | null = null;
  private mode: 'candle' | 'line' | null = null;
  private protection: IPriceLine[] = [];

  mount(host: HTMLElement): void {
    if (this.host === host && this.chart) return;
    this.destroy();
    this.host = host;
    host.replaceChildren();
    this.chart = createChart(host, {
      autoSize: true,
      width: Math.max(host.clientWidth, 300),
      height: Math.max(host.clientHeight, 320),
      layout: {
        background: { type: ColorType.Solid, color: '#FFFcf8' },
        textColor: '#6E788A',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: 12,
      },
      grid: {
        vertLines: { color: '#F1EEE6' },
        horzLines: { color: '#F1EEE6' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#141B2D', width: 1, style: 3, labelBackgroundColor: '#141B2D' },
        horzLine: { color: '#141B2D', width: 1, style: 3, labelBackgroundColor: '#141B2D' },
      },
      rightPriceScale: { borderColor: '#E6E1D6' },
      timeScale: { borderColor: '#E6E1D6', timeVisible: true, secondsVisible: false },
      handleScroll: { vertTouchDrag: false },
    });
    requestAnimationFrame(() => {
      if (!this.chart || !this.host) return;
      const width = this.host.clientWidth;
      const height = this.host.clientHeight;
      if (width > 0 && height > 0) this.chart.resize(width, height);
    });
  }

  setCandles(rows: Candle[], patterns: PatternHit[] | null, onCrosshair?: (text: string) => void, fit = false): void {
    if (!this.chart || !this.host) return;
    if (this.mode !== 'candle') {
      this.clearSeries();
      this.candles = this.chart.addCandlestickSeries({
        upColor: '#16A34A',
        downColor: '#D45D56',
        borderVisible: false,
        wickUpColor: '#16A34A',
        wickDownColor: '#D45D56',
      });
      this.volume = this.chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'vol',
      });
      this.chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
      this.candles.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.24 } });
      this.mode = 'candle';
      this.bindCrosshair(onCrosshair);
    }
    const reference = rows[rows.length - 1]?.close ?? rows[0]?.close ?? 1;
    this.candles?.applyOptions({ priceFormat: priceFormat(reference) });
    const data = rows.map((row) => ({
      time: row.time as UTCTimestamp,
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
    }));
    this.candles?.setData(data);
    this.volume?.setData(
      rows.map((row) => ({
        time: row.time as UTCTimestamp,
        value: row.volume,
        color: row.close >= row.open ? 'rgba(22,163,74,0.35)' : 'rgba(212,93,86,0.3)',
      })),
    );
    const markers: SeriesMarker<UTCTimestamp>[] = (patterns ?? []).slice(-10).map((hit) => ({
      time: hit.time as UTCTimestamp,
      position: hit.bias === 'bearish' ? 'aboveBar' : 'belowBar',
      color: hit.bias === 'bearish' ? '#D45D56' : hit.bias === 'bullish' ? '#16A34A' : '#5C6B82',
      shape: 'circle' as const,
      text: '',
      size: 0.6,
    }));
    this.candles?.setMarkers(markers);
    if (fit && data.length) this.chart.timeScale().fitContent();
  }

  setLine(points: { time: number; value: number }[], onCrosshair?: (text: string) => void, fit = false): void {
    if (!this.chart || !this.host) return;
    if (this.mode !== 'line') {
      this.clearSeries();
      this.line = this.chart.addLineSeries({ color: '#16A34A', lineWidth: 2, priceLineVisible: false });
      this.mode = 'line';
      this.bindCrosshair(onCrosshair);
    }
    const reference = points[points.length - 1]?.value ?? points[0]?.value ?? 1;
    this.line?.applyOptions({ priceFormat: priceFormat(reference) });
    const data = points
      .filter((point) => point.value > 0)
      .map((point) => ({ time: point.time as UTCTimestamp, value: point.value }));
    this.line?.setData(data);
    if (fit && data.length) this.chart.timeScale().fitContent();
  }

  setProtectionLines(lines: { price: number; title: string; color: string }[]): void {
    const series = this.candles ?? this.line;
    if (!series) return;
    for (const line of this.protection) series.removePriceLine(line);
    this.protection = [];
    for (const line of lines) {
      if (!(line.price > 0)) continue;
      this.protection.push(
        series.createPriceLine({
          price: line.price,
          color: line.color,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: line.title,
        }),
      );
    }
  }

  private bindCrosshair(onCrosshair?: (text: string) => void): void {
    if (!this.chart || !onCrosshair) return;
    this.chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        onCrosshair('');
        return;
      }
      const row = this.candles ? param.seriesData.get(this.candles) : this.line ? param.seriesData.get(this.line) : undefined;
      if (!row) {
        onCrosshair('');
        return;
      }
      if ('open' in row && 'high' in row && 'low' in row && 'close' in row) {
        const bar = row as { open: number; high: number; low: number; close: number };
        onCrosshair(`O ${formatPx(bar.open)}  H ${formatPx(bar.high)}  L ${formatPx(bar.low)}  C ${formatPx(bar.close)}`);
      } else if ('value' in row) {
        const point = row as { value: number };
        onCrosshair(`Price ${formatPx(point.value)}`);
      }
    });
  }

  private clearSeries(): void {
    this.protection = [];
    if (!this.chart) return;
    if (this.candles) this.chart.removeSeries(this.candles);
    if (this.volume) this.chart.removeSeries(this.volume);
    if (this.line) this.chart.removeSeries(this.line);
    this.candles = null;
    this.volume = null;
    this.line = null;
    this.mode = null;
  }

  refit(): void {
    if (!this.chart || !this.host) return;
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (width > 0 && height > 0) this.chart.resize(width, height);
  }

  destroy(): void {
    this.chart?.remove();
    this.chart = null;
    this.candles = null;
    this.volume = null;
    this.line = null;
    this.mode = null;
    this.host = null;
  }
}
