/** Usage assumptions for the cost projections on /test and in eval/results.md. Edit freely. */
export const USAGE = {
  budgetUsd: 20, // the OpenRouter / AI budget for the app
  usersPerMonth: 1000,
  newRecipesPerUserPerMonth: 4, // imports that aren't already cached
  cookSessionsPerUserPerMonth: 3,
  cacheHitRate: 0.4, // share of imports already read for someone else (same video → $0)
};
