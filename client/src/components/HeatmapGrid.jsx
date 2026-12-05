import { Fragment } from 'react';
import { OverlayTrigger, Tooltip } from 'react-bootstrap';
import { heatStyle, HEAT_EMPTY, HEAT_STEPS } from '../utils/heat';
import { unitColor } from '../utils/constants';

/**
 * Topic (or unit) x year grid. Darker = asked more.
 * Clicking a cell calls onCellClick(row, year).
 */
export default function HeatmapGrid({ data, metric = 'count', onCellClick }) {
  const { years, rows, papersPerYear } = data;
  const max = data.max[metric] || 0;
  const maxTotal = Math.max(1, ...rows.map((r) => r.total[metric]));
  const grouped = data.groupBy === 'topic';
  const unitWord = metric === 'marks' ? 'marks' : 'questions';

  let lastUnit = null;
  return (
    <div className="heatmap-wrap">
      <table className="heatmap">
        <thead>
          <tr>
            <th className="hm-label-col">{grouped ? 'Topic' : 'Unit'}</th>
            {years.map((y) => (
              <th key={y} className="hm-year">
                <div>{y}</div>
                <div className="hm-papers">
                  {papersPerYear[y]} paper{papersPerYear[y] === 1 ? '' : 's'}
                </div>
              </th>
            ))}
            <th className="hm-total-col">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const showUnitHeader = grouped && row.unit !== lastUnit;
            lastUnit = row.unit;
            const everyYear = years.length > 1 && row.yearsAsked === years.length;
            return (
              <Fragment key={row.id}>
                {showUnitHeader && (
                  <tr className="hm-unit-row">
                    <td colSpan={years.length + 2}>
                      <span className="hm-unit-dot" style={{ background: row.unit ? unitColor(row.unit) : '#9ca3af' }} />
                      {row.unit ? `Unit ${row.unit}` : 'Not tagged yet'}
                    </td>
                  </tr>
                )}
                <tr>
                  <th scope="row" className="hm-label">
                    <span className="hm-label-text" title={row.topics ? row.topics.join(', ') : row.label}>
                      {row.label}
                    </span>
                    {everyYear && (
                      <span className="hm-flag" title="Asked every year">
                        <i className="bi bi-fire" />
                      </span>
                    )}
                    {row.topics && <div className="hm-sub">{row.topics.length} topics</div>}
                  </th>
                  {years.map((y) => {
                    const cell = row.cells[y] || { count: 0, marks: 0 };
                    const v = cell[metric];
                    return (
                      <td key={y} className="hm-cell-td">
                        <OverlayTrigger
                          placement="top"
                          overlay={
                            <Tooltip>
                              <strong>{row.label}</strong> in {y}
                              <br />
                              {cell.count} question{cell.count === 1 ? '' : 's'} · {cell.marks} marks
                              {cell.count > 0 && (
                                <>
                                  <br />
                                  Click to see them
                                </>
                              )}
                            </Tooltip>
                          }
                        >
                          <button
                            type="button"
                            className="hm-cell"
                            style={heatStyle(v, max)}
                            disabled={!cell.count}
                            onClick={() => onCellClick && onCellClick(row, y)}
                            aria-label={`${row.label}, ${y}: ${v} ${unitWord}`}
                          >
                            {v || ''}
                          </button>
                        </OverlayTrigger>
                      </td>
                    );
                  })}
                  <td className="hm-total">
                    <div className="hm-total-bar">
                      <span style={{ width: `${(row.total[metric] / maxTotal) * 100}%` }} />
                    </div>
                    <span className="hm-total-num">{row.total[metric]}</span>
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function HeatLegend({ max, metric }) {
  const word = metric === 'marks' ? 'marks' : 'questions';
  return (
    <div className="heat-legend d-flex align-items-center gap-2 small text-muted">
      <span>Fewer {word}</span>
      <span className="heat-swatch" style={{ background: HEAT_EMPTY }} title="0" />
      {HEAT_STEPS.map((c) => (
        <span key={c} className="heat-swatch" style={{ background: c }} />
      ))}
      <span>More (max {max})</span>
    </div>
  );
}
