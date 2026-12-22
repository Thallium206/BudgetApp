import type { CSSProperties, ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { formatMonthLabel } from "../../domain/transactionFilters";
import {
  formatAmount,
  formatCompactAmount,
  formatCount,
  formatDate,
  formatNumber,
  formatShortMonthLabel,
  formatSignedAmount,
  getSignedAmountToneClass,
} from "../../shared/formatters";
import {
  formatCustomNumber,
  parseDateAsUtc,
  type CustomCategorySummary,
  type CustomFieldSummary,
} from "./customFieldGraphModel";
import {
  buildGraphExpenseCategorySeries,
  getDefaultGraphMonthPoint,
  getGraphCategoryColumnCount,
  getGraphCategoryDetailWidthPx,
  getGraphExpenseCategories,
  getGraphExpenseCategoryCount,
  getGraphSelectedPointForMonth,
  getSignedGraphLineY,
  getSignedGraphScaleMaxCents,
  getSignedGraphScaleTicks,
  GRAPH_AXIS_WIDTH_PX,
  GRAPH_DAY_STEP_WIDTH,
  GRAPH_LINE_CHART_HEIGHT,
  GRAPH_LINE_CHART_TOP_OFFSET,
  groupGraphDailyPointsByMonth,
  isGraphPointSelected,
  isWeekendDate,
  type BudgetGraphReport,
  type GraphDailyPoint,
  type GraphExpenseSeries,
} from "./graphReport";

export function GraphsView({
  customCategorySummaries,
  excludeTransfers,
  filterPanel,
  graphReport,
  lockedDate,
  onChangeLockedDate,
  onToggleExcludeTransfers,
}: {
  customCategorySummaries: CustomCategorySummary[];
  excludeTransfers: boolean;
  filterPanel: ReactNode;
  graphReport: BudgetGraphReport;
  lockedDate?: string;
  onChangeLockedDate: (date: string | undefined) => void;
  onToggleExcludeTransfers: (nextValue: boolean) => void;
}) {
  return (
    <section className="view-stack graphs-view">
      <div className="overview-control-strip">
        <label className="toggle-line fancy-toggle">
          <input
            checked={excludeTransfers}
            onChange={(event) => onToggleExcludeTransfers(event.target.checked)}
            type="checkbox"
          />
          <span>Exclure les transferts des analyses par catégorie</span>
        </label>
      </div>

      {filterPanel}

      <div className="graph-metric-grid">
        <GraphMetricCard
          label="Balance totale"
          value={formatAmount(graphReport.totalNetCents)}
        />
        <GraphMetricCard
          label="Moyenne mensuelle"
          value={formatAmount(graphReport.averageMonthlyNetCents)}
        />
        <GraphMetricCard
          label="Moyenne/jour"
          value={formatAmount(graphReport.averageDailyNetCents)}
        />
        <GraphMetricCard
          label="Transactions"
          value={formatNumber(graphReport.transactionCount)}
        />
      </div>

      <section className="report-section graph-timeline-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Chronologie</p>
            <h2>Rythme mensuel du solde</h2>
          </div>
          <span className="section-note">
            {formatCount(graphReport.monthKeys.length, "mois")} ·{" "}
            {formatCount(graphReport.transactionCount, "transaction")}
          </span>
        </div>

        <DailyExpenseTimeline
          lockedDate={lockedDate}
          onChangeLockedDate={onChangeLockedDate}
          report={graphReport}
        />
      </section>

      <div className="graph-table-grid">
        <MonthlyComparisonTable report={graphReport} />
        <CategoryMonthMatrix report={graphReport} />
      </div>

      {customCategorySummaries.length > 0 ? (
        <SpecialCategoryDataSection
          monthKeys={graphReport.monthKeys}
          summaries={customCategorySummaries}
        />
      ) : null}
    </section>
  );
}

function SpecialCategoryDataSection({
  monthKeys,
  summaries,
}: {
  monthKeys: string[];
  summaries: CustomCategorySummary[];
}) {
  return (
    <section className="report-section graph-special-data-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Données spéciales</p>
          <h2>Évolution des valeurs de la catégorie</h2>
        </div>
        <span className="section-note">
          Moyennes mensuelles et évolution par jour renseigné.
        </span>
      </div>

      <div className="graph-special-category-list">
        {summaries.map((summary) => (
          <article className="graph-special-category" key={summary.category.id}>
            <header className="graph-special-category-header">
              <span
                className="color-dot"
                style={{ backgroundColor: summary.category.color }}
              />
              <div>
                <h3>{summary.category.name}</h3>
                <span>
                  {formatCount(summary.transactionCount, "transaction")}
                </span>
              </div>
            </header>

            <div className="graph-table-scroll">
              <table className="dense-table graph-special-data-table graph-special-transaction-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="right-header">Payé</th>
                    {summary.fields.map((fieldSummary) => (
                      <th className="right-header" key={fieldSummary.field.id}>
                        {fieldSummary.field.label}
                        {fieldSummary.field.unit
                          ? ` (${fieldSummary.field.unit})`
                          : ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDate(row.date)}</td>
                      <td className="amount-cell">
                        {formatAmount(Math.abs(row.amountCents))}
                      </td>
                      {summary.fields.map((fieldSummary) => (
                        <td
                          className="amount-cell graph-special-value-cell"
                          key={`${row.id}-${fieldSummary.field.id}`}
                        >
                          {row.values[fieldSummary.field.id] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="graph-table-scroll">
              <table className="dense-table graph-special-data-table">
                <thead>
                  <tr>
                    <th>Valeur</th>
                    {monthKeys.map((monthKey) => (
                      <th className="right-header" key={monthKey}>
                        {formatShortMonthLabel(monthKey)}
                      </th>
                    ))}
                    <th className="right-header">Période</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.fields.map((fieldSummary) => (
                    <tr key={fieldSummary.field.id}>
                      <th scope="row">
                        <span className="graph-special-field-label">
                          {fieldSummary.field.label}
                          {fieldSummary.field.unit ? (
                            <small>{fieldSummary.field.unit}</small>
                          ) : null}
                        </span>
                      </th>
                      {fieldSummary.monthValues.map((monthValue) => (
                        <td
                          className="amount-cell graph-special-value-cell"
                          key={`${fieldSummary.field.id}-${monthValue.monthKey}`}
                        >
                          <strong>{monthValue.displayValue}</strong>
                          {monthValue.valueCount > 0 ? (
                            <small>
                              {formatCount(monthValue.valueCount, "valeur")}
                            </small>
                          ) : null}
                        </td>
                      ))}
                      <td className="amount-cell graph-special-value-cell">
                        <strong>{fieldSummary.totalDisplayValue}</strong>
                        {fieldSummary.totalValueCount > 0 ? (
                          <small>
                            {formatCount(
                              fieldSummary.totalValueCount,
                              "valeur",
                            )}
                          </small>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="graph-special-chart-grid">
              {summary.fields
                .filter((fieldSummary) => fieldSummary.field.type === "number")
                .map((fieldSummary) => (
                  <CustomFieldEvolutionChart
                    color={summary.category.color}
                    key={fieldSummary.field.id}
                    summary={fieldSummary}
                  />
                ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function CustomFieldEvolutionChart({
  color,
  summary,
}: {
  color: string;
  summary: CustomFieldSummary;
}) {
  const points = summary.dailyPoints;
  if (points.length === 0) {
    return (
      <div className="graph-special-chart graph-special-chart-empty">
        <h4>{summary.field.label}</h4>
        <p className="quiet-management-state">
          Aucune valeur numérique renseignée.
        </p>
      </div>
    );
  }

  const width = 760;
  const height = 220;
  const padding = { bottom: 34, left: 70, right: 20, top: 20 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const values = points.map((point) => point.value);
  const rawMinimum = Math.min(...values);
  const rawMaximum = Math.max(...values);
  const valuePadding =
    rawMinimum === rawMaximum ? Math.max(Math.abs(rawMinimum) * 0.08, 1) : 0;
  const minimum = rawMinimum - valuePadding;
  const maximum = rawMaximum + valuePadding;
  const valueSpan = Math.max(maximum - minimum, 1);
  const firstDay = parseDateAsUtc(points[0].date);
  const lastDay = parseDateAsUtc(points[points.length - 1].date);
  const daySpan = Math.max((lastDay - firstDay) / 86_400_000, 1);
  const chartPoints = points.map((point) => {
    const elapsedDays = (parseDateAsUtc(point.date) - firstDay) / 86_400_000;
    return {
      ...point,
      x: padding.left + (elapsedDays / daySpan) * plotWidth,
      y: padding.top + ((maximum - point.value) / valueSpan) * plotHeight,
    };
  });
  const polyline = chartPoints
    .map((point) => `${point.x},${point.y}`)
    .join(" ");
  const axisValues = [maximum, minimum + valueSpan / 2, minimum];

  return (
    <div className="graph-special-chart">
      <div className="graph-special-chart-heading">
        <h4>{summary.field.label}</h4>
        <span>
          {formatCount(points.length, "jour renseigné", "jours renseignés")}
          {summary.field.unit ? ` · ${summary.field.unit}` : ""}
        </span>
      </div>
      <svg
        aria-label={`Évolution journalière de ${summary.field.label}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        viewBox={`0 0 ${width} ${height}`}
      >
        <title>Évolution journalière de {summary.field.label}</title>
        {axisValues.map((axisValue, index) => {
          const y =
            padding.top +
            (index / Math.max(axisValues.length - 1, 1)) * plotHeight;
          return (
            <g key={`${summary.field.id}-axis-${index}`}>
              <line
                className="graph-special-grid-line"
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
              />
              <text
                className="graph-special-axis-label"
                x={padding.left - 8}
                y={y + 4}
              >
                {formatCustomNumber(axisValue)}
              </text>
            </g>
          );
        })}
        {polyline ? (
          <polyline
            className="graph-special-line"
            points={polyline}
            style={{ stroke: color }}
          />
        ) : null}
        {chartPoints.map((point) => (
          <circle
            className="graph-special-point"
            cx={point.x}
            cy={point.y}
            key={point.date}
            r={4}
            style={{ fill: color }}
          >
            <title>
              {formatDate(point.date)} · {formatCustomNumber(point.value)}
              {summary.field.unit ? ` ${summary.field.unit}` : ""} ·{" "}
              {formatCount(point.valueCount, "valeur")}
            </title>
          </circle>
        ))}
        <text
          className="graph-special-date-label"
          x={padding.left}
          y={height - 8}
        >
          {formatDate(points[0].date)}
        </text>
        {points.length > 1 ? (
          <text
            className="graph-special-date-label"
            textAnchor="end"
            x={width - padding.right}
            y={height - 8}
          >
            {formatDate(points[points.length - 1].date)}
          </text>
        ) : null}
      </svg>
    </div>
  );
}

function DailyExpenseTimeline({
  lockedDate,
  onChangeLockedDate,
  report,
}: {
  lockedDate?: string;
  onChangeLockedDate: (date: string | undefined) => void;
  report: BudgetGraphReport;
}) {
  const [hoveredPointDate, setHoveredPointDate] = useState<
    string | undefined
  >();
  const [showTotalBalance, setShowTotalBalance] = useState(true);
  const [showPositiveMovements, setShowPositiveMovements] = useState(true);
  const [showNegativeMovements, setShowNegativeMovements] = useState(true);
  const [visibleAccountIds, setVisibleAccountIds] = useState<string[]>([]);
  const [visibleCategoryIds, setVisibleCategoryIds] = useState<string[]>([]);
  const lockedDayOfMonth = lockedDate
    ? Number(lockedDate.slice(8, 10))
    : undefined;
  const selectedPoint = useMemo(() => {
    const matchingPoint = report.dailyPoints.find(
      (point) => point.date === hoveredPointDate,
    );
    return matchingPoint ?? getDefaultGraphMonthPoint(report.dailyPoints);
  }, [report.dailyPoints, hoveredPointDate]);

  useEffect(() => {
    if (
      hoveredPointDate &&
      !report.dailyPoints.some((point) => point.date === hoveredPointDate)
    ) {
      setHoveredPointDate(undefined);
    }
  }, [report.dailyPoints, hoveredPointDate]);

  useEffect(() => {
    if (
      lockedDate !== undefined &&
      !report.dailyPoints.some((point) => point.date === lockedDate)
    ) {
      onChangeLockedDate(undefined);
    }
  }, [lockedDate, onChangeLockedDate, report.dailyPoints]);

  useEffect(() => {
    setVisibleAccountIds((currentAccountIds) =>
      currentAccountIds.filter((accountId) =>
        report.accountIds.includes(accountId),
      ),
    );
  }, [report.accountIds]);

  const categorySeries = useMemo(
    () => buildGraphExpenseCategorySeries(report.dailyPoints),
    [report.dailyPoints],
  );

  useEffect(() => {
    const nextCategoryIds = categorySeries.map((series) => series.categoryId);
    setVisibleCategoryIds((currentCategoryIds) => {
      const retainedIds = currentCategoryIds.filter((categoryId) =>
        nextCategoryIds.includes(categoryId),
      );
      return retainedIds.length > 0 ? retainedIds : nextCategoryIds;
    });
  }, [categorySeries]);

  if (report.monthSummaries.length === 0) {
    return (
      <p className="quiet-management-state">
        Aucune donnée à afficher pour le périmètre sélectionné.
      </p>
    );
  }

  const dailyPointsByMonth = groupGraphDailyPointsByMonth(report.dailyPoints);
  const detailedExpenseCents = categorySeries.reduce(
    (total, series) => total + series.totalExpenseCents,
    0,
  );
  const visibleAccountIdSet = new Set(visibleAccountIds);
  const accountSeries = report.accountIds.map((accountId, index) => ({
    accountId,
    color: getAccountGraphColor(index),
  }));
  const visibleScaleValues = report.dailyPoints.flatMap((point) => [
    ...(showTotalBalance ? [point.accountBalanceCents] : []),
    ...visibleAccountIds.map(
      (accountId) => point.accountBalancesCents[accountId] ?? 0,
    ),
    ...(showPositiveMovements && point.incomeCents > 0
      ? [point.incomeCents]
      : []),
    ...(showNegativeMovements && point.expenseCents > 0
      ? [-point.expenseCents]
      : []),
    ...point.categoryDetails
      .filter((detail) => visibleCategoryIds.includes(detail.categoryId))
      .map((detail) => -detail.expenseCents),
  ]);
  const graphScaleMaxCents = getSignedGraphScaleMaxCents(
    visibleScaleValues.reduce(
      (maximum, value) => Math.max(maximum, Math.abs(value)),
      0,
    ),
  );
  const graphScaleTicks = getSignedGraphScaleTicks(graphScaleMaxCents);
  const maxDayColumnCount = Math.max(
    ...report.monthSummaries.map((month) => month.dayCount),
    1,
  );
  const selectedDate = selectedPoint?.date;
  const selectedPointsByMonth = new Map<string, GraphDailyPoint | undefined>(
    report.monthSummaries.map(
      (month): [string, GraphDailyPoint | undefined] => {
        const dailyPoints = dailyPointsByMonth.get(month.monthKey) ?? [];
        return [
          month.monthKey,
          getGraphSelectedPointForMonth(
            dailyPoints,
            selectedPoint,
            lockedDayOfMonth,
          ),
        ];
      },
    ),
  );
  const maxExpenseCategoryCount = Math.max(
    0,
    ...report.dailyPoints.map((point) => getGraphExpenseCategoryCount(point)),
  );
  const categoryColumnCount = getGraphCategoryColumnCount(
    maxExpenseCategoryCount,
  );
  const detailColumnWidth = getGraphCategoryDetailWidthPx(categoryColumnCount);

  function previewPoint(point: GraphDailyPoint) {
    if (lockedDayOfMonth === undefined) {
      setHoveredPointDate(point.date);
    }
  }

  function lockPoint(point: GraphDailyPoint) {
    onChangeLockedDate(point.date);
    setHoveredPointDate(point.date);
  }

  function toggleAccountSeries(accountId: string) {
    setVisibleAccountIds((currentAccountIds) =>
      currentAccountIds.includes(accountId)
        ? currentAccountIds.filter((currentId) => currentId !== accountId)
        : [...currentAccountIds, accountId],
    );
  }

  function toggleCategorySeries(categoryId: string) {
    setVisibleCategoryIds((currentCategoryIds) =>
      currentCategoryIds.includes(categoryId)
        ? currentCategoryIds.filter((currentId) => currentId !== categoryId)
        : [...currentCategoryIds, categoryId],
    );
  }

  return (
    <>
      <GraphSeriesLegend
        accountSeries={accountSeries}
        categorySeries={categorySeries}
        lockedDayOfMonth={lockedDayOfMonth}
        onClearLockedDay={() => onChangeLockedDate(undefined)}
        onToggleAccount={toggleAccountSeries}
        onToggleCategory={toggleCategorySeries}
        onToggleNegativeMovements={setShowNegativeMovements}
        onTogglePositiveMovements={setShowPositiveMovements}
        onToggleTotalBalance={setShowTotalBalance}
        showNegativeMovements={showNegativeMovements}
        showPositiveMovements={showPositiveMovements}
        showTotalBalance={showTotalBalance}
        totalExpenseCents={detailedExpenseCents}
        visibleAccountIds={visibleAccountIds}
        visibleCategoryIds={visibleCategoryIds}
      />
      <div
        className="graph-scroll-shell"
        aria-label="Rythme mensuel du solde par mois"
      >
        <div className="graph-timeline">
          {report.monthSummaries.map((month) => {
            const dailyPoints = dailyPointsByMonth.get(month.monthKey) ?? [];
            const monthSelectedPoint = selectedPointsByMonth.get(
              month.monthKey,
            );
            const chartWidth = Math.max(
              maxDayColumnCount * GRAPH_DAY_STEP_WIDTH,
              1,
            );
            const dayColumnTemplate = `repeat(${maxDayColumnCount}, ${GRAPH_DAY_STEP_WIDTH}px)`;
            const chartPoints = dailyPoints.map((point, index) => ({
              ...point,
              x: index * GRAPH_DAY_STEP_WIDTH + GRAPH_DAY_STEP_WIDTH / 2,
            }));
            const accountBalancePolylinePoints = chartPoints
              .map(
                (point) =>
                  `${point.x},${getSignedGraphLineY(point.accountBalanceCents, graphScaleMaxCents)}`,
              )
              .join(" ");
            const accountPolylinePoints = accountSeries
              .filter((series) => visibleAccountIdSet.has(series.accountId))
              .map((series) => ({
                ...series,
                points: chartPoints
                  .map(
                    (point) =>
                      `${point.x},${getSignedGraphLineY(
                        point.accountBalancesCents[series.accountId] ?? 0,
                        graphScaleMaxCents,
                      )}`,
                  )
                  .join(" "),
              }));
            const zeroY = getSignedGraphLineY(0, graphScaleMaxCents);
            const categoryPointSeries = categorySeries
              .filter((series) =>
                visibleCategoryIds.includes(series.categoryId),
              )
              .map((series) => ({
                ...series,
                points: chartPoints
                  .map((point) => {
                    const detail = point.categoryDetails.find(
                      (candidate) => candidate.categoryId === series.categoryId,
                    );
                    return detail && detail.expenseCents > 0
                      ? {
                          date: point.date,
                          expenseCents: detail.expenseCents,
                          x: point.x,
                          y: getSignedGraphLineY(
                            -detail.expenseCents,
                            graphScaleMaxCents,
                          ),
                        }
                      : undefined;
                  })
                  .filter(
                    (
                      point,
                    ): point is {
                      date: string;
                      expenseCents: number;
                      x: number;
                      y: number;
                    } => point !== undefined,
                  ),
              }));

            return (
              <article className="graph-month-group" key={month.monthKey}>
                <header className="graph-month-header">
                  <div>
                    <h3>{formatMonthLabel(month.monthKey)}</h3>
                    <span>
                      vs moyenne{" "}
                      {formatSignedAmount(month.deltaAverageNetCents)} ·{" "}
                      {formatNumber(month.activeDayCount)}/
                      {formatNumber(month.dayCount)} jours actifs
                    </span>
                  </div>
                  <div className="graph-month-total">
                    <small>Balance du mois</small>
                    <strong
                      className={getSignedAmountToneClass(month.netCents)}
                    >
                      {formatAmount(month.netCents)}
                    </strong>
                  </div>
                </header>

                <div
                  className="graph-month-body"
                  style={
                    {
                      "--graph-detail-width": `${detailColumnWidth}px`,
                    } as CSSProperties
                  }
                >
                  <GraphInlineDayDetailPanel
                    categoryColumnCount={categoryColumnCount}
                    lockedDayOfMonth={lockedDayOfMonth}
                    monthLabel={formatMonthLabel(month.monthKey)}
                    point={monthSelectedPoint}
                  />

                  <div className="graph-chart-column">
                    <GraphPointSummaryStrip
                      lockedDayOfMonth={lockedDayOfMonth}
                      point={monthSelectedPoint}
                    />

                    <div
                      className="graph-day-grid"
                      style={
                        {
                          "--graph-axis-width": `${GRAPH_AXIS_WIDTH_PX}px`,
                          gridTemplateColumns: `${GRAPH_AXIS_WIDTH_PX}px ${dayColumnTemplate}`,
                        } as CSSProperties
                      }
                    >
                      <div className="graph-axis-spacer" aria-hidden="true">
                        {graphScaleTicks.map((tick) => (
                          <span
                            className="graph-axis-label"
                            key={tick}
                            style={{
                              top: `${
                                GRAPH_LINE_CHART_TOP_OFFSET +
                                getSignedGraphLineY(tick, graphScaleMaxCents)
                              }px`,
                            }}
                          >
                            {formatCompactAmount(tick)}
                          </span>
                        ))}
                      </div>
                      <div className="graph-scale-layer" aria-hidden="true">
                        {graphScaleTicks.map((tick) => (
                          <span
                            className="graph-scale-tick"
                            key={tick}
                            style={{
                              top: `${
                                GRAPH_LINE_CHART_TOP_OFFSET +
                                getSignedGraphLineY(tick, graphScaleMaxCents)
                              }px`,
                            }}
                          />
                        ))}
                      </div>
                      <div
                        className="graph-weekend-layer"
                        style={
                          {
                            gridTemplateColumns: dayColumnTemplate,
                          } as CSSProperties
                        }
                        aria-hidden="true"
                      >
                        {Array.from(
                          { length: maxDayColumnCount },
                          (_, index) => {
                            const point = dailyPoints[index];
                            return (
                              <span
                                className={
                                  point && isWeekendDate(point.date)
                                    ? "is-weekend"
                                    : ""
                                }
                                key={`${month.monthKey}-weekend-${index}`}
                              />
                            );
                          },
                        )}
                      </div>
                      <svg
                        aria-label={`Solde des comptes et mouvements quotidiens pour ${formatMonthLabel(
                          month.monthKey,
                        )}`}
                        className="graph-line-svg"
                        preserveAspectRatio="none"
                        role="img"
                        viewBox={`0 0 ${chartWidth} ${GRAPH_LINE_CHART_HEIGHT}`}
                      >
                        <line
                          className="graph-zero-line-svg"
                          x1={0}
                          x2={chartWidth}
                          y1={zeroY}
                          y2={zeroY}
                        />
                        {showPositiveMovements
                          ? chartPoints.map((point) =>
                              point.incomeCents > 0 ? (
                                <line
                                  className="graph-daily-movement-bar is-positive"
                                  key={`${point.date}-positive-movements`}
                                  x1={point.x - 2}
                                  x2={point.x - 2}
                                  y1={zeroY}
                                  y2={getSignedGraphLineY(
                                    point.incomeCents,
                                    graphScaleMaxCents,
                                  )}
                                />
                              ) : null,
                            )
                          : null}
                        {showNegativeMovements
                          ? chartPoints.map((point) =>
                              point.expenseCents > 0 ? (
                                <line
                                  className="graph-daily-movement-bar is-negative"
                                  key={`${point.date}-negative-movements`}
                                  x1={point.x + 2}
                                  x2={point.x + 2}
                                  y1={zeroY}
                                  y2={getSignedGraphLineY(
                                    -point.expenseCents,
                                    graphScaleMaxCents,
                                  )}
                                />
                              ) : null,
                            )
                          : null}
                        {showTotalBalance && accountBalancePolylinePoints ? (
                          <polyline
                            className="graph-line-path graph-total-line-path"
                            points={accountBalancePolylinePoints}
                          />
                        ) : null}
                        {accountPolylinePoints.map((series) => (
                          <polyline
                            className="graph-line-path graph-account-line-path"
                            key={`${month.monthKey}-${series.accountId}`}
                            points={series.points}
                            style={{ stroke: series.color }}
                          />
                        ))}
                        {categoryPointSeries.flatMap((series) =>
                          series.points.map((point) => (
                            <circle
                              className="graph-category-expense-point"
                              cx={point.x}
                              cy={point.y}
                              key={`${month.monthKey}-${series.categoryId}-${point.date}`}
                              r={5}
                              style={{ fill: series.color }}
                            >
                              <title>
                                {series.categoryName} · {formatDate(point.date)}{" "}
                                · {formatAmount(-point.expenseCents)}
                              </title>
                            </circle>
                          )),
                        )}
                        {showTotalBalance
                          ? chartPoints.map((point) => (
                              <circle
                                className={`graph-line-point ${point.dailyMovementCents !== 0 ? "has-movement" : ""} ${
                                  isGraphPointSelected(
                                    point,
                                    selectedDate,
                                    lockedDayOfMonth,
                                  )
                                    ? "is-selected"
                                    : ""
                                }`}
                                cx={point.x}
                                cy={getSignedGraphLineY(
                                  point.accountBalanceCents,
                                  graphScaleMaxCents,
                                )}
                                key={point.date}
                                r={point.dailyMovementCents !== 0 ? 3.8 : 2.3}
                              />
                            ))
                          : null}
                      </svg>
                      {dailyPoints.map((point) => {
                        const isWeekend = isWeekendDate(point.date);
                        const title = `${formatDate(point.date)} · mouvement du jour ${formatAmount(
                          point.dailyMovementCents,
                        )} · solde des comptes ${formatAmount(point.accountBalanceCents)} · ${formatCount(
                          point.transactionCount,
                          "transaction",
                        )}`;

                        return (
                          <button
                            aria-pressed={isGraphPointSelected(
                              point,
                              selectedDate,
                              lockedDayOfMonth,
                            )}
                            aria-label={title}
                            className={`graph-day ${point.dailyMovementCents !== 0 ? "has-movement" : ""} ${
                              isWeekend ? "is-weekend" : ""
                            } ${isGraphPointSelected(point, selectedDate, lockedDayOfMonth) ? "is-selected" : ""}`}
                            key={point.date}
                            onClick={() => lockPoint(point)}
                            onFocus={() => previewPoint(point)}
                            onMouseEnter={() => previewPoint(point)}
                            onMouseMove={() => previewPoint(point)}
                            onPointerEnter={() => previewPoint(point)}
                            type="button"
                          >
                            <span className="graph-day-label">
                              {point.dayOfMonth}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </>
  );
}

function GraphSeriesLegend({
  accountSeries,
  categorySeries,
  lockedDayOfMonth,
  onClearLockedDay,
  onToggleAccount,
  onToggleCategory,
  onToggleNegativeMovements,
  onTogglePositiveMovements,
  onToggleTotalBalance,
  showNegativeMovements,
  showPositiveMovements,
  showTotalBalance,
  totalExpenseCents,
  visibleAccountIds,
  visibleCategoryIds,
}: {
  accountSeries: Array<{ accountId: string; color: string }>;
  categorySeries: GraphExpenseSeries[];
  lockedDayOfMonth?: number;
  onClearLockedDay: () => void;
  onToggleAccount: (accountId: string) => void;
  onToggleCategory: (categoryId: string) => void;
  onToggleNegativeMovements: (nextValue: boolean) => void;
  onTogglePositiveMovements: (nextValue: boolean) => void;
  onToggleTotalBalance: (nextValue: boolean) => void;
  showNegativeMovements: boolean;
  showPositiveMovements: boolean;
  showTotalBalance: boolean;
  totalExpenseCents: number;
  visibleAccountIds: string[];
  visibleCategoryIds: string[];
}) {
  const visibleCategorySeries = categorySeries.slice(0, 8);
  const hiddenCategoryCount = Math.max(
    0,
    categorySeries.length - visibleCategorySeries.length,
  );
  const visibleAccountIdSet = new Set(visibleAccountIds);
  const visibleCategoryIdSet = new Set(visibleCategoryIds);

  return (
    <div className="graph-legend-panel">
      <div
        className="graph-series-controls"
        aria-label="Séries affichées sur le graphe"
      >
        <strong>Afficher sur le graphe</strong>
        <div className="graph-reading-legend">
          <label
            className={`graph-reading-legend-item ${showTotalBalance ? "is-selected" : ""}`}
          >
            <input
              checked={showTotalBalance}
              onChange={(event) => onToggleTotalBalance(event.target.checked)}
              type="checkbox"
            />
            <span className="graph-legend-mark account-balance" />
            <span>Solde total</span>
          </label>
          {accountSeries.map((series) => (
            <label
              className={`graph-reading-legend-item ${
                visibleAccountIdSet.has(series.accountId) ? "is-selected" : ""
              }`}
              key={series.accountId}
            >
              <input
                checked={visibleAccountIdSet.has(series.accountId)}
                onChange={() => onToggleAccount(series.accountId)}
                type="checkbox"
              />
              <span
                className="graph-legend-mark account-balance"
                style={{ backgroundColor: series.color }}
              />
              <span>{series.accountId}</span>
            </label>
          ))}
          <label
            className={`graph-reading-legend-item ${showPositiveMovements ? "is-selected" : ""}`}
          >
            <input
              checked={showPositiveMovements}
              onChange={(event) =>
                onTogglePositiveMovements(event.target.checked)
              }
              type="checkbox"
            />
            <span className="graph-legend-mark movement-positive" />
            <span>Mouvements positifs</span>
          </label>
          <label
            className={`graph-reading-legend-item ${showNegativeMovements ? "is-selected" : ""}`}
          >
            <input
              checked={showNegativeMovements}
              onChange={(event) =>
                onToggleNegativeMovements(event.target.checked)
              }
              type="checkbox"
            />
            <span className="graph-legend-mark movement-negative" />
            <span>Mouvements négatifs</span>
          </label>
          {visibleCategorySeries.map((series) => (
            <label
              className={`graph-reading-legend-item ${
                visibleCategoryIdSet.has(series.categoryId) ? "is-selected" : ""
              }`}
              key={series.categoryId}
            >
              <input
                checked={visibleCategoryIdSet.has(series.categoryId)}
                onChange={() => onToggleCategory(series.categoryId)}
                type="checkbox"
              />
              <span
                className="graph-legend-mark category-expense"
                style={{ backgroundColor: series.color }}
              />
              <span>{series.categoryName}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="graph-reading-legend" aria-label="Repères du graphe">
        <span className="graph-reading-legend-item">
          <span className="graph-legend-mark zero" />
          <span>Ligne zéro</span>
        </span>
        <span className="graph-reading-legend-item">
          <span className="graph-legend-mark weekend" />
          <span>Week-end</span>
        </span>
        {lockedDayOfMonth !== undefined ? (
          <button
            className="graph-day-lock-button"
            onClick={onClearLockedDay}
            type="button"
          >
            Jour {formatNumber(lockedDayOfMonth)} verrouillé · déverrouiller
          </button>
        ) : (
          <span className="graph-reading-legend-item is-muted">
            Clic sur un jour = verrouiller
          </span>
        )}
      </div>

      <p className="graph-math-note">
        L'échelle s'adapte automatiquement aux séries cochées.{" "}
        <strong>Mouvement du jour</strong> = entrées + sorties du jour.{" "}
        <strong>Solde d'un compte</strong> = solde de la veille + mouvements du
        jour sur ce compte. Les lignes « Début » servent de soldes d'ouverture
        et ne sont pas comptées comme mouvements.
      </p>

      <div
        className="graph-series-legend"
        aria-label="Dépenses par catégorie dans le périmètre"
      >
        <span className="graph-series-legend-item is-total">
          <span className="graph-series-line-swatch" />
          <span>Dépenses détaillées</span>
          <small>{formatAmount(-totalExpenseCents)}</small>
        </span>
        {visibleCategorySeries.map((series) => (
          <span className="graph-series-legend-item" key={series.categoryId}>
            <span
              className="graph-series-line-swatch"
              style={{ backgroundColor: series.color }}
            />
            <span>{series.categoryName}</span>
            <small>{formatAmount(-series.totalExpenseCents)}</small>
          </span>
        ))}
        {hiddenCategoryCount > 0 ? (
          <span className="graph-series-legend-item is-muted">
            + {formatCount(hiddenCategoryCount, "catégorie")}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function GraphPointSummaryStrip({
  lockedDayOfMonth,
  point,
}: {
  lockedDayOfMonth?: number;
  point?: GraphDailyPoint;
}) {
  if (!point) {
    return (
      <div className="graph-point-summary-strip is-empty" aria-live="polite">
        <strong>
          {lockedDayOfMonth === undefined
            ? "Survolez un jour"
            : `Jour ${formatNumber(lockedDayOfMonth)} absent ce mois`}
        </strong>
      </div>
    );
  }

  return (
    <div className="graph-point-summary-strip" aria-live="polite">
      <span>
        <small>Date</small>
        <strong>{formatDate(point.date)}</strong>
      </span>
      <span>
        <small>Mouvement du jour</small>
        <strong className={getSignedAmountToneClass(point.dailyMovementCents)}>
          {formatAmount(point.dailyMovementCents)}
        </strong>
      </span>
      <span>
        <small>Solde des comptes</small>
        <strong className={getSignedAmountToneClass(point.accountBalanceCents)}>
          {formatAmount(point.accountBalanceCents)}
        </strong>
      </span>
      <span className="graph-transaction-count">
        <small>{formatCount(point.transactionCount, "transaction")}</small>
      </span>
    </div>
  );
}

function GraphInlineDayDetailPanel({
  categoryColumnCount,
  lockedDayOfMonth,
  monthLabel,
  point,
}: {
  categoryColumnCount: number;
  lockedDayOfMonth?: number;
  monthLabel: string;
  point?: GraphDailyPoint;
}) {
  const categoryColumnStyle = {
    "--graph-category-column-count": categoryColumnCount,
  } as CSSProperties;

  if (!point) {
    return (
      <section
        className="graph-inline-detail-panel"
        style={categoryColumnStyle}
      >
        <header className="graph-inline-detail-header">
          <div className="graph-inline-detail-title">
            <span>{monthLabel}</span>
            <h3>Dépenses du jour</h3>
          </div>
          <span>Aucune date</span>
        </header>
        <p className="quiet-management-state">
          {lockedDayOfMonth === undefined
            ? "Survolez un jour."
            : `Pas de jour ${formatNumber(lockedDayOfMonth)} pour ce mois.`}
        </p>
      </section>
    );
  }

  const expenseCategories = getGraphExpenseCategories(point);

  return (
    <section
      className="graph-inline-detail-panel"
      style={categoryColumnStyle}
      aria-live="polite"
    >
      <header className="graph-inline-detail-header">
        <div className="graph-inline-detail-title">
          <span>{monthLabel}</span>
          <h3>Dépenses du jour</h3>
        </div>
        <span>{formatCount(expenseCategories.length, "catégorie")}</span>
      </header>

      <div className="graph-inline-detail-content">
        <div className="graph-inline-detail-block">
          {expenseCategories.length > 0 ? (
            <div className="graph-detail-category-list">
              {expenseCategories.map((category) => {
                const expenseAmountCents = -category.expenseCents;
                const share =
                  point.expenseCents > 0
                    ? category.expenseCents / point.expenseCents
                    : 0;

                return (
                  <article
                    className="graph-detail-category-row"
                    key={category.categoryId}
                  >
                    <div className="graph-detail-category-main">
                      <span className="graph-tooltip-label">
                        <span
                          className="color-dot"
                          style={{ backgroundColor: category.color }}
                        />
                        {category.categoryName}
                      </span>
                      <strong
                        className={getSignedAmountToneClass(expenseAmountCents)}
                      >
                        {formatAmount(expenseAmountCents)}
                      </strong>
                    </div>
                    <div
                      className="graph-detail-category-bar"
                      aria-hidden="true"
                    >
                      <span
                        style={{
                          backgroundColor: category.color,
                          width: `${Math.max(share * 100, 2)}%`,
                        }}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="quiet-management-state">
              Aucune dépense catégorisée.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function MonthlyComparisonTable({ report }: { report: BudgetGraphReport }) {
  return (
    <section className="report-section graph-table-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Comparatif</p>
          <h2>Synthèse mensuelle</h2>
        </div>
        <span className="section-note">
          Mouvements signés, rythme moyen et écarts.
        </span>
      </div>

      <div className="graph-table-scroll">
        <table className="dense-table graph-comparison-table">
          <thead>
            <tr>
              <th>Mois</th>
              <th className="right-header">Balance</th>
              <th className="right-header">Moy./jour</th>
              <th className="right-header">Vs mois précédent</th>
              <th className="right-header">Vs moyenne</th>
              <th className="right-header">Jours actifs</th>
              <th className="right-header">Transactions</th>
            </tr>
          </thead>
          <tbody>
            {report.monthSummaries.length > 0 ? (
              report.monthSummaries.map((month) => (
                <tr key={month.monthKey}>
                  <th scope="row">{formatMonthLabel(month.monthKey)}</th>
                  <td
                    className={`amount-cell ${getSignedAmountToneClass(month.netCents)}`}
                  >
                    {formatAmount(month.netCents)}
                  </td>
                  <td
                    className={`amount-cell ${getSignedAmountToneClass(Math.round(month.netCents / Math.max(month.dayCount, 1)))}`}
                  >
                    {formatAmount(
                      Math.round(month.netCents / Math.max(month.dayCount, 1)),
                    )}
                  </td>
                  <td
                    className={`amount-cell ${
                      month.deltaPreviousNetCents === undefined
                        ? ""
                        : getSignedAmountToneClass(month.deltaPreviousNetCents)
                    }`}
                  >
                    {month.deltaPreviousNetCents === undefined
                      ? "—"
                      : formatSignedAmount(month.deltaPreviousNetCents)}
                  </td>
                  <td
                    className={`amount-cell ${getSignedAmountToneClass(month.deltaAverageNetCents)}`}
                  >
                    {formatSignedAmount(month.deltaAverageNetCents)}
                  </td>
                  <td className="amount-cell">
                    {formatNumber(month.activeDayCount)}/
                    {formatNumber(month.dayCount)}
                  </td>
                  <td className="amount-cell">
                    {formatNumber(month.transactionCount)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="empty-table-state" colSpan={7}>
                  Aucun mois à comparer pour ces filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CategoryMonthMatrix({ report }: { report: BudgetGraphReport }) {
  const chronologicalMonthIndexes = report.monthKeys
    .map((monthKey, index) => ({ index, monthKey }))
    .sort((left, right) => left.monthKey.localeCompare(right.monthKey));
  const visibleCategoryMonthTotals = report.monthKeys.map((_, monthIndex) =>
    report.categoryRows.reduce(
      (total, row) => total + (row.monthNetCents[monthIndex] ?? 0),
      0,
    ),
  );
  const visibleCategoryPeriodTotal = visibleCategoryMonthTotals.reduce(
    (total, amountCents) => total + amountCents,
    0,
  );
  const visibleCategoryMonthlyAverage =
    report.monthKeys.length === 0
      ? 0
      : Math.round(visibleCategoryPeriodTotal / report.monthKeys.length);

  return (
    <section className="report-section graph-table-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Tableau croisé</p>
          <h2>Balance par catégorie et par mois</h2>
        </div>
        <span className="section-note">Colonnes mois + moyenne + total.</span>
      </div>

      <div className="graph-table-scroll">
        <table className="dense-table graph-month-matrix">
          <thead>
            <tr>
              <th>Catégorie</th>
              {chronologicalMonthIndexes.map(({ monthKey }) => (
                <th className="right-header" key={monthKey}>
                  {formatShortMonthLabel(monthKey)}
                </th>
              ))}
              <th className="right-header">Moyenne</th>
              <th className="right-header">Total</th>
            </tr>
          </thead>
          <tbody>
            {report.categoryRows.length > 0 ? (
              report.categoryRows.map((row) => (
                <tr key={row.categoryId}>
                  <th scope="row">
                    <span className="graph-category-label">
                      <span
                        className="color-dot"
                        style={{ backgroundColor: row.color }}
                      />
                      <span>
                        {row.categoryName}
                        <small>
                          {formatCount(row.transactionCount, "transaction")}
                        </small>
                      </span>
                    </span>
                  </th>
                  {chronologicalMonthIndexes.map(({ index, monthKey }) => {
                    const amountCents = row.monthNetCents[index] ?? 0;
                    return (
                      <td
                        className={`amount-cell ${getSignedAmountToneClass(amountCents)}`}
                        key={`${row.categoryId}-${monthKey}`}
                      >
                        {amountCents === 0 ? "—" : formatAmount(amountCents)}
                      </td>
                    );
                  })}
                  <td
                    className={`amount-cell ${getSignedAmountToneClass(row.averageNetCents)}`}
                  >
                    {formatAmount(row.averageNetCents)}
                  </td>
                  <td
                    className={`amount-cell ${getSignedAmountToneClass(row.totalNetCents)}`}
                  >
                    {formatAmount(row.totalNetCents)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  className="empty-table-state"
                  colSpan={report.monthKeys.length + 3}
                >
                  Aucune catégorie à comparer pour ces filtres.
                </td>
              </tr>
            )}
          </tbody>
          {report.monthKeys.length > 0 ? (
            <tfoot>
              <tr>
                <th scope="row">Balance totale</th>
                {chronologicalMonthIndexes.map(({ index, monthKey }) => {
                  const netCents = visibleCategoryMonthTotals[index] ?? 0;
                  return (
                    <td
                      className={`amount-cell ${getSignedAmountToneClass(netCents)}`}
                      key={monthKey}
                    >
                      {formatAmount(netCents)}
                    </td>
                  );
                })}
                <td
                  className={`amount-cell ${getSignedAmountToneClass(visibleCategoryMonthlyAverage)}`}
                >
                  {formatAmount(visibleCategoryMonthlyAverage)}
                </td>
                <td
                  className={`amount-cell ${getSignedAmountToneClass(visibleCategoryPeriodTotal)}`}
                >
                  {formatAmount(visibleCategoryPeriodTotal)}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </section>
  );
}

function GraphMetricCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function getAccountGraphColor(index: number): string {
  const colors = [
    "#8a4f9e",
    "#d0782c",
    "#16878b",
    "#a33f63",
    "#6d7d2f",
    "#4d68b0",
  ];
  return colors[index % colors.length];
}
