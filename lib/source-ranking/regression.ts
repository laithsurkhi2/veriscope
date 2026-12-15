/**
 * lib/source-ranking/regression.ts
 *
 * Applies the linear-regression model trained offline by ml/train.py
 * (scikit-learn LinearRegression). The model file holds only numbers:
 *
 *   predicted_usefulness = intercept + w1·relevance_recency + w2·authority
 *                        + w3·evidence_quality + w4·editorial_transparency
 *
 * clamped to 0–100. The app never runs Python. The JSON is imported
 * statically, so Next.js bundles it into the server build (no filesystem
 * reads at runtime); it is validated once and reused for every source.
 *
 * If the file is missing fields, corrupt, or trained on different features,
 * getUsefulnessModel() reports why and the ranker falls back to the
 * rule-based 35/25/25/15 score — never silently.
 */

import modelJson from './model/usefulness-model.json';
import type { FactorScores } from './factors';

export const MODEL_SCHEMA = 'truthai.usefulness-regression';

/** Model feature name → the app's factor score it reads. */
export const REGRESSION_FEATURES = {
  relevance_recency:      'relevanceRecency',
  authority:              'authority',
  evidence_quality:       'evidenceQuality',
  editorial_transparency: 'editorialTransparency',
} as const satisfies Record<string, keyof FactorScores>;

export type RegressionFeature = keyof typeof REGRESSION_FEATURES;

export interface UsefulnessModel {
  readonly modelVersion: string;
  readonly labelsOrigin: string;
  /** Order of the coefficients, exactly as recorded at training time. */
  readonly featureNames: readonly RegressionFeature[];
  readonly intercept: number;
  readonly coefficients: readonly number[];
}

export type ModelLoad =
  | { readonly usable: true; readonly model: UsefulnessModel }
  | { readonly usable: false; readonly reason: string };

/** Checks a parsed model file. Never throws. */
export function validateUsefulnessModel(raw: unknown): ModelLoad {
  if (typeof raw !== 'object' || raw === null) return { usable: false, reason: 'model file is missing or not a JSON object' };
  const m = raw as Record<string, unknown>;
  if (m['schema'] !== MODEL_SCHEMA) return { usable: false, reason: `unexpected model schema ${String(m['schema'])}` };
  if (m['modelType'] !== 'LinearRegression') return { usable: false, reason: `unsupported model type ${String(m['modelType'])}` };

  const names = m['featureNames'];
  const expected = Object.keys(REGRESSION_FEATURES);
  if (!Array.isArray(names) || names.length !== expected.length || !names.every((n) => expected.includes(n)) ||
      new Set(names).size !== expected.length) {
    return { usable: false, reason: `model features ${JSON.stringify(names)} do not match ${JSON.stringify(expected)}` };
  }
  const coef = m['coefficients'];
  if (!Array.isArray(coef) || coef.length !== names.length || !coef.every((c) => typeof c === 'number' && Number.isFinite(c))) {
    return { usable: false, reason: 'model coefficients are missing or not finite numbers' };
  }
  if (typeof m['intercept'] !== 'number' || !Number.isFinite(m['intercept'])) {
    return { usable: false, reason: 'model intercept is missing or not a finite number' };
  }
  return {
    usable: true,
    model: {
      modelVersion: String(m['modelVersion'] ?? 'unknown'),
      labelsOrigin: String(m['labelsOrigin'] ?? 'unknown'),
      featureNames: names as RegressionFeature[],
      intercept: m['intercept'] as number,
      coefficients: coef as number[],
    },
  };
}

/**
 * Predicted usefulness (0–100), or null when any input is missing, not a
 * number, or outside 0–100 — the caller then uses the rule-based score.
 */
export function predictUsefulness(model: UsefulnessModel, scores: FactorScores): number | null {
  let z = model.intercept;
  for (let i = 0; i < model.featureNames.length; i++) {
    const x = (scores as unknown as Record<string, unknown>)[REGRESSION_FEATURES[model.featureNames[i]!]];
    if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 100) return null;
    z += model.coefficients[i]! * x;
  }
  return Math.round(Math.max(0, Math.min(100, z)) * 100) / 100;
}

let loaded: ModelLoad | null = null;

/** The app's model (lib/source-ranking/model/usefulness-model.json), validated once. */
export function getUsefulnessModel(): ModelLoad {
  if (!loaded) {
    loaded = validateUsefulnessModel(modelJson);
    if (!loaded.usable) console.warn(`[ranking] regression model unavailable — using rule-based ranking: ${loaded.reason}`);
  }
  return loaded;
}
