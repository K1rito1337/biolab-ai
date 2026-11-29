export type RegressionModel =
  | "linear"
  | "polynomial"
  | "multiple"
  | "ridge"
  | "lasso"
  | "exponential";

export type RegressionRow = {
  id: string;
  name: string;
  actual: number;
  features: Record<string, number>;
};

export type RegressionFit = {
  model: RegressionModel;
  coefficients: number[];
  intercept: number;
  featureKeys: string[];
  r2: number | null;
  rmse: number | null;
  mae: number | null;
  points: Array<{ x: number; actual: number; fitted: number; name: string }>;
  equation: string;
  warning: string | null;
  predict: (values: Record<string, number>) => number | null;
};

function solve(matrix: number[][], vector: number[]): number[] | null {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    }
    if (Math.abs(a[pivot][col]) < 1e-10) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j += 1) a[col][j] /= divisor;
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j += 1) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row[n]);
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function fitLeastSquares(rows: RegressionRow[], keys: string[], ridge = 0): number[] | null {
  const columns = keys.length + 1;
  const matrix = Array.from({ length: columns }, () => Array(columns).fill(0));
  const vector = Array(columns).fill(0);
  for (const row of rows) {
    const x = [1, ...keys.map((key) => row.features[key])];
    for (let i = 0; i < columns; i += 1) {
      vector[i] += x[i] * row.actual;
      for (let j = 0; j < columns; j += 1) matrix[i][j] += x[i] * x[j];
    }
  }
  for (let i = 1; i < columns; i += 1) matrix[i][i] += ridge;
  return solve(matrix, vector);
}

function fitLasso(rows: RegressionRow[], keys: string[], lambda = 0.08): number[] {
  const yMean = mean(rows.map((row) => row.actual));
  const xMeans = keys.map((key) => mean(rows.map((row) => row.features[key])));
  const xScales = keys.map((key, i) => {
    const variance = mean(rows.map((row) => (row.features[key] - xMeans[i]) ** 2));
    return Math.sqrt(variance) || 1;
  });
  const xs = rows.map((row) => keys.map((key, i) => (row.features[key] - xMeans[i]) / xScales[i]));
  const ys = rows.map((row) => row.actual - yMean);
  const weights = keys.map(() => 0);
  for (let pass = 0; pass < 1500; pass += 1) {
    let largestChange = 0;
    for (let j = 0; j < keys.length; j += 1) {
      let rho = 0;
      let norm = 0;
      for (let i = 0; i < rows.length; i += 1) {
        const residual = ys[i] - xs[i].reduce((sum, x, k) => sum + (k === j ? 0 : x * weights[k]), 0);
        rho += xs[i][j] * residual;
        norm += xs[i][j] ** 2;
      }
      const next = norm === 0 ? 0 : Math.sign(rho) * Math.max(0, Math.abs(rho) - lambda * rows.length) / norm;
      largestChange = Math.max(largestChange, Math.abs(next - weights[j]));
      weights[j] = next;
    }
    if (largestChange < 1e-8) break;
  }
  const coefficients = weights.map((weight, i) => weight / xScales[i]);
  const intercept = yMean - coefficients.reduce((sum, coefficient, i) => sum + coefficient * xMeans[i], 0);
  return [intercept, ...coefficients];
}

export function fitRegression(
  inputRows: RegressionRow[],
  model: RegressionModel,
  selectedFeatureKeys: string[],
): RegressionFit | null {
  const keys = model === "multiple" || model === "ridge" || model === "lasso"
    ? selectedFeatureKeys
    : selectedFeatureKeys.slice(0, 1);
  if (!keys.length || inputRows.length < Math.max(3, keys.length + 2)) return null;
  const rows = inputRows.filter((row) => keys.every((key) => Number.isFinite(row.features[key])));
  if (rows.length < Math.max(3, keys.length + 2)) return null;
  if (model === "exponential" && rows.some((row) => row.actual <= 0)) return null;

  let coefficients: number[];
  let featureKeys = keys;
  let intercept = 0;
  let predict: (values: Record<string, number>) => number;

  if (model === "polynomial") {
    const key = keys[0];
    const expanded = rows.map((row) => ({ ...row, features: { x: row.features[key], x2: row.features[key] ** 2 } }));
    const fitted = fitLeastSquares(expanded, ["x", "x2"]);
    if (!fitted) return null;
    coefficients = fitted;
    intercept = fitted[0];
    featureKeys = [key];
    predict = (values) => intercept + coefficients[1] * values[key] + coefficients[2] * values[key] ** 2;
  } else if (model === "exponential") {
    const key = keys[0];
    const transformed = rows.map((row) => ({ ...row, actual: Math.log(row.actual) }));
    const fitted = fitLeastSquares(transformed, [key]);
    if (!fitted) return null;
    coefficients = fitted;
    intercept = Math.exp(fitted[0]);
    featureKeys = [key];
    predict = (values) => Math.exp(fitted[0] + fitted[1] * values[key]);
  } else if (model === "lasso") {
    coefficients = fitLasso(rows, keys);
    intercept = coefficients[0];
    predict = (values) => intercept + keys.reduce((sum, key, i) => sum + coefficients[i + 1] * values[key], 0);
  } else {
    const fitted = fitLeastSquares(rows, keys, model === "ridge" ? 0.1 : 0);
    if (!fitted) return null;
    coefficients = fitted;
    intercept = fitted[0];
    predict = (values) => intercept + keys.reduce((sum, key, i) => sum + coefficients[i + 1] * values[key], 0);
  }

  const points = rows.map((row) => {
    const fitted = predict(row.features);
    return { x: row.features[featureKeys[0]], actual: row.actual, fitted, name: row.name };
  });
  const actuals = points.map((point) => point.actual);
  const predictions = points.map((point) => point.fitted);
  const average = mean(actuals);
  const ssTotal = actuals.reduce((sum, value) => sum + (value - average) ** 2, 0);
  const ssResidual = actuals.reduce((sum, value, i) => sum + (value - predictions[i]) ** 2, 0);
  const r2 = ssTotal > 0 ? 1 - ssResidual / ssTotal : null;
  const rmse = Math.sqrt(mean(actuals.map((value, i) => (value - predictions[i]) ** 2)));
  const mae = mean(actuals.map((value, i) => Math.abs(value - predictions[i])));
  const equation = model === "polynomial"
    ? `y = ${coefficients[2].toFixed(3)}x² ${coefficients[1] < 0 ? "−" : "+"} ${Math.abs(coefficients[1]).toFixed(3)}x ${coefficients[0] < 0 ? "−" : "+"} ${Math.abs(coefficients[0]).toFixed(3)}`
    : model === "exponential"
      ? `y = ${intercept.toFixed(3)} × e^(${coefficients[1].toFixed(3)}x)`
      : `y = ${intercept.toFixed(3)} + ${coefficients.slice(1).map((value, i) => `${value.toFixed(3)}·${keys[i]}`).join(" + ")}`;
  const warning = r2 !== null && r2 < 0.3
    ? "The model explains little of the variation in these observations. Avoid relying on its predictions."
    : rows.length < 10
      ? "Small dataset: treat this model as exploratory and validate it with more measurements."
      : null;

  return { model, coefficients, intercept, featureKeys, r2, rmse, mae, points, equation, warning, predict: (values) => {
    if (!featureKeys.every((key) => Number.isFinite(values[key]))) return null;
    const result = predict(values);
    return Number.isFinite(result) ? result : null;
  } };
}

/** Selects a one-feature model using deterministic k-fold validation, then refits it on all rows. */
export function fitBestRegression(rows: RegressionRow[], featureKeys: string[]): RegressionFit | null {
  if (featureKeys.length !== 1 || rows.length < 4) return null;
  const candidates: RegressionModel[] = ["linear", "polynomial", "ridge", "lasso"];
  if (rows.every((row) => row.actual > 0)) candidates.push("exponential");
  const folds = Math.min(5, rows.length);
  let bestModel: RegressionModel | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    let squaredError = 0;
    let tested = 0;
    let valid = true;
    for (let fold = 0; fold < folds; fold += 1) {
      const training = rows.filter((_, index) => index % folds !== fold);
      const validation = rows.filter((_, index) => index % folds === fold);
      const fitted = fitRegression(training, candidate, featureKeys);
      if (!fitted) { valid = false; break; }
      for (const row of validation) {
        const estimate = fitted.predict(row.features);
        if (estimate === null) { valid = false; break; }
        squaredError += (row.actual - estimate) ** 2;
        tested += 1;
      }
      if (!valid) break;
    }
    if (!valid || tested === 0) continue;
    const score = Math.sqrt(squaredError / tested);
    if (score < bestScore) { bestScore = score; bestModel = candidate; }
  }

  if (!bestModel) return null;
  const finalFit = fitRegression(rows, bestModel, featureKeys);
  if (!finalFit) return null;
  return {
    ...finalFit,
    warning: finalFit.warning ?? `Selected by ${folds}-fold cross-validation (RMSE ${bestScore.toFixed(3)}). This is a model comparison, not proof of predictive reliability.`,
  };
}
