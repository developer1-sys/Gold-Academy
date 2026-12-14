import { useMemo } from 'react';

const MATRIX_SIZE = 25;

function isFinderCell(row: number, col: number): boolean | null {
  const corners: Array<[number, number]> = [
    [0, 0],
    [0, MATRIX_SIZE - 7],
    [MATRIX_SIZE - 7, 0],
  ];
  for (const [r0, c0] of corners) {
    const dr = row - r0;
    const dc = col - c0;
    if (dr >= 0 && dr < 7 && dc >= 0 && dc < 7) {
      if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
      if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
      return false;
    }
    if (dr >= -1 && dr <= 7 && dc >= -1 && dc <= 7) {
      return false;
    }
  }
  return null;
}

function isAlignmentCell(row: number, col: number): boolean | null {
  const center = MATRIX_SIZE - 7; // 18
  const dr = Math.abs(row - center);
  const dc = Math.abs(col - center);
  if (dr <= 2 && dc <= 2) {
    if (dr === 2 || dc === 2 || (dr === 0 && dc === 0)) return true;
    return false;
  }
  return null;
}

export function generateDeterministicQrMatrix(token: string): boolean[][] {
  const safeToken = token || 'LA-SMART-CARD';
  let seed = 2166136261;
  for (let i = 0; i < safeToken.length; i += 1) {
    seed ^= safeToken.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }

  const nextBit = (idx: number): boolean => {
    let x = (seed ^ Math.imul(idx + 1, 2654435761)) >>> 0;
    x ^= x >>> 13;
    x = Math.imul(x, 1274126177) >>> 0;
    x ^= x >>> 16;
    return (x & 1) === 1;
  };

  const grid: boolean[][] = [];
  for (let r = 0; r < MATRIX_SIZE; r += 1) {
    const rowArr: boolean[] = [];
    for (let c = 0; c < MATRIX_SIZE; c += 1) {
      const finder = isFinderCell(r, c);
      if (finder !== null) {
        rowArr.push(finder);
        continue;
      }
      const align = isAlignmentCell(r, c);
      if (align !== null) {
        rowArr.push(align);
        continue;
      }
      if (r === 6 || c === 6) {
        rowArr.push((r + c) % 2 === 0);
        continue;
      }
      rowArr.push(nextBit(r * MATRIX_SIZE + c));
    }
    grid.push(rowArr);
  }
  return grid;
}

export function buildQrRectPaths(token: string): string {
  const grid = generateDeterministicQrMatrix(token);
  const parts: string[] = [];
  for (let r = 0; r < MATRIX_SIZE; r += 1) {
    for (let c = 0; c < MATRIX_SIZE; c += 1) {
      if (grid[r][c]) {
        parts.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }
  return parts.join('');
}

export interface SmartQrMatrixProps {
  token: string;
  version: number;
  status: 'active' | 'suspended' | 'expired';
  size?: number;
}

export function SmartQrMatrix({
  token,
  version,
  status,
  size = 136,
}: SmartQrMatrixProps) {
  const pathData = useMemo(() => buildQrRectPaths(token), [token]);
  const isInactive = status !== 'active';

  return (
    <div className="relative inline-flex flex-col items-center gap-1.5 shrink-0">
      <div
        className={`relative p-2.5 rounded-lg border transition-colors duration-state-change ${
          isInactive
            ? 'bg-light-error-container/25 border-light-error/45'
            : 'bg-white border-light-outline-variant'
        }`}
      >
        <svg
          width={size}
          height={size}
          viewBox={`-1 -1 ${MATRIX_SIZE + 2} ${MATRIX_SIZE + 2}`}
          role="img"
          aria-label={`رمز QR للبطاقة الذكية ${token}`}
          className={`block ${isInactive ? 'opacity-25' : 'opacity-100'}`}
          shapeRendering="crispEdges"
        >
          <rect
            x={-1}
            y={-1}
            width={MATRIX_SIZE + 2}
            height={MATRIX_SIZE + 2}
            fill="#FFFFFF"
          />
          <path d={pathData} fill={isInactive ? '#93000A' : '#191110'} />
        </svg>

        {isInactive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/75 rounded-lg p-2 text-center">
            <span className="material-symbols-outlined text-light-error text-[28px]" aria-hidden="true">
              lock
            </span>
            <span className="font-mono text-label-sm font-bold text-light-error">
              {status === 'expired' ? 'EXPIRED' : 'SUSPENDED'}
            </span>
          </div>
        )}
      </div>
      <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
        {isInactive ? 'التحقق مقفل' : `V${version} · ${token.slice(-4)}`}
      </span>
    </div>
  );
}
