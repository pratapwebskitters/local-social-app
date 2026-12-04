const productionBranches = new Set(['main', 'refs/heads/main']);

export function legalIssues(documents) {
  const issues = [];
  function check(value, path) {
    if (typeof value === 'string' && value.includes('[FILL IN]')) issues.push(path);
    else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) check(child, path + '.' + key);
    }
  }
  for (const [locale, pages] of Object.entries(documents)) check(pages, locale);
  return issues;
}

export function enforceLegalBuild(documents, env) {
  const main = [env.WORKERS_CI_BRANCH, env.GITHUB_REF, env.GITHUB_REF_NAME]
    .some(branch => productionBranches.has(branch));
  if (env.LEGAL_BUILD_MODE === 'preview' && !main) return;
  const issues = legalIssues(documents);
  if (issues.length) {
    throw new Error('Production legal text still contains [FILL IN]:\n' +
      issues.join('\n') + '\nComplete the legal text. For local or non-main preview builds only, set LEGAL_BUILD_MODE=preview.');
  }
}
