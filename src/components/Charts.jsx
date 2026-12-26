import { useEffect, useRef, useState } from 'react';

/** One row per item: label, bar, number. `--n` keeps a short set from stretching. */
export function Bars({ rows, max = Math.max(...rows.map((row) => row.value), 1), format }) {
  return (
    <dl className="bars" style={{ '--n': rows.length }}>
      {rows.map((row) => (
        <div key={row.label} className={row.mark ? 'is-marked' : undefined}>
          <dt>{row.label}</dt>
          <dd><i style={{ width: `${(100 * row.value) / max}%` }} /><span>{format(row.value)}</span></dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * `also`: the key of a second column whose value is written out, when the title is about it.
 * `span`: the keys to mark instead of the tallest, when the title names a stretch.
 */
export function Columns({ label, columns, tick, mark, also, span }) {
  const max = Math.max(...columns.map((column) => column.value), 1);
  const top = (column) => (100 * column.value) / max;
  const tallest = columns.reduce((best, column) => (column.value > best.value ? column : best), columns[0]);
  const labelled = mark || tallest;
  // The marked column is named on the axis, and the ticks beside it make room.
  const at = columns.findIndex((column) => column.key === labelled.key);
  const markTick = (column, i) => (i === at ? <b>{mark.label}</b> : Math.abs(i - at) < 3 && i > at - 3 ? '' : tick(column, i));
  return (
    <div className="columns" role="img" aria-label={`${label}: ${columns.map((c) => `${c.label} ${c.value}`).join(', ')}`}>
      {columns.map((column, i) => (
        <div key={column.label} className={(span ? span.includes(column.key) : labelled.key === column.key) ? 'is-marked' : undefined} title={`${column.label}: ${column.value}`}>
          <i style={{ height: `${(100 * column.value) / max}%` }} />
          {!span && (column.key === labelled.key || column.key === also) && (
            <span className="columns__value" style={{ bottom: `${top(column)}%` }}>{column.value.toLocaleString()}</span>
          )}
          <span className="columns__tick">{mark ? markTick(column, i) : tick(column, i)}</span>
        </div>
      ))}
    </div>
  );
}

/** A finding: the sentence, what it rests on, and one chart that fills the rest. */
export function Figure({ title, basis, children, chart }) {
  // Bars may shrink to this many rows of 34 px; below that the page of the figure scrolls.
  const rows = chart?.type === Bars ? chart.props.rows.length : 0;
  return (
    <article className="figure">
      <header><h1>{title}</h1><div className="figure__say">{children}</div></header>
      <div className="figure__body" style={{ '--n': rows }}>{chart}</div>
      <footer className="figure__basis">{basis}</footer>
    </article>
  );
}

/** A part of a whole, one square per unit, as large as the space allows. */
export function Units({ total, marked, labels, note }) {
  const box = useRef(null);
  const [columns, setColumns] = useState(16);
  useEffect(() => {
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = box.current;
      let best = [0, 1];
      for (let n = 1; n <= total; n += 1) {
        const side = Math.min(w / n, h / Math.ceil(total / n));
        if (side > best[0]) best = [side, n];
      }
      setColumns(best[1]);
    };
    const watcher = new ResizeObserver(fit);
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [total]);
  const rows = Math.ceil(total / columns);
  return (
    <div className="units">
      <p className="units__key">
        <span className="is-marked"><i /><b>{labels[0]}</b></span><span><i />{labels[1]}</span><span className="note">{note}</span>
      </p>
      <div className="units__field" ref={box}>
        <svg viewBox={`0 0 ${columns} ${rows}`} preserveAspectRatio="xMinYMin meet" role="img" aria-label={labels.join(', ')}>
          {Array.from({ length: total }, (_, i) => <rect key={`square ${i}`} x={(i % columns) + 0.04} y={Math.floor(i / columns) + 0.04} width="0.92" height="0.92" className={i < marked ? 'is-marked' : undefined} />)}
        </svg>
      </div>
    </div>
  );
}

/**
 * `words`: the cells are sentences, so on a phone each row becomes a short paragraph.
 * `spare`: the column a phone has no room for.
 */
export function Table({ heads, rows, words, spare }) {
  const kind = (i, cell) => [typeof cell === 'number' && 'n', i === spare && 'spare'].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`table${words ? ' table--words' : ''}`} tabIndex={0}>
      <table>
        <thead><tr>{heads.map((head, i) => <th key={head} className={kind(i, rows[0]?.[i])}>{head}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row[0])}>
              {row.map((cell, i) => <td key={heads[i]} className={kind(i, cell)}>{typeof cell === 'number' ? cell.toLocaleString() : cell || '–'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
