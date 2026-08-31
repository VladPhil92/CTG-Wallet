const branch = process.env.VERCEL_GIT_COMMIT_REF?.trim()

if (branch && branch !== 'master') {
  console.log(`[vercel] Skipping automatic preview build for branch ${branch}; GitHub CI is the branch quality gate.`)
  process.exit(0)
}

console.log(branch === 'master'
  ? '[vercel] Production branch detected; continue build.'
  : '[vercel] No Git branch context detected; continue manual build.')
process.exit(1)
