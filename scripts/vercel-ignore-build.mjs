import { evaluateVercelBuildPolicy } from './vercel-build-policy.mjs'

const branch = process.env.VERCEL_GIT_COMMIT_REF?.trim()
const decision = evaluateVercelBuildPolicy(branch)

if (!decision.shouldBuild) {
  console.log(`[vercel] Skipping automatic build for branch ${branch}; branch is outside the controlled preview fallback allowlist.`)
  process.exit(0)
}

if (branch === 'master') {
  console.log('[vercel] Production branch detected; continue build.')
} else if (branch) {
  console.log(`[vercel] Controlled stabilization preview detected (${branch}); continue build as CI fallback.`)
} else {
  console.log('[vercel] No Git branch context detected; continue manual build.')
}

process.exit(1)
