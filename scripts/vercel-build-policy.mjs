export const CONTROLLED_PREVIEW_PREFIXES = Object.freeze(['stabilization/'])

const normalized = (value) => value?.trim() ?? ''

export function evaluateVercelBuildPolicy(branchValue) {
  const branch = normalized(branchValue)

  if (!branch) {
    return {
      shouldBuild: true,
      reason: 'manual-no-git-ref',
    }
  }

  if (branch === 'master') {
    return {
      shouldBuild: true,
      reason: 'production-master',
    }
  }

  if (CONTROLLED_PREVIEW_PREFIXES.some(prefix => branch.startsWith(prefix))) {
    return {
      shouldBuild: true,
      reason: 'controlled-stabilization-preview',
    }
  }

  return {
    shouldBuild: false,
    reason: 'branch-not-eligible-for-vercel-fallback',
  }
}

export function assertVercelDeploymentBoundary(environment = process.env) {
  const vercelEnvironment = normalized(environment.VERCEL_ENV)
  const branch = normalized(environment.VERCEL_GIT_COMMIT_REF)
  const broadcast = normalized(environment.VITE_CANONICAL_WALLET_BROADCAST_ENABLED)

  if (vercelEnvironment === 'production' && branch && branch !== 'master') {
    throw new Error(`VERCEL_PRODUCTION_NON_MASTER_BLOCKED:${branch}`)
  }

  if (vercelEnvironment === 'preview') {
    if (branch && !CONTROLLED_PREVIEW_PREFIXES.some(prefix => branch.startsWith(prefix))) {
      throw new Error(`VERCEL_PREVIEW_BRANCH_NOT_ALLOWLISTED:${branch}`)
    }
    if (broadcast !== 'false') {
      throw new Error('VERCEL_PREVIEW_BROADCAST_MUST_BE_FALSE')
    }
  }

  return {
    branch: branch || null,
    environment: vercelEnvironment || null,
    broadcast: broadcast || null,
  }
}
