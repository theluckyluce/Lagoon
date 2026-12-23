const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
process.chdir(path.resolve(__dirname, '..'))
const marker = 'backend/dist/.lagoon-build'
function fingerprint() {
  const hash = createHash('sha256')
  function include(file) {
    if (file === marker) return
    const stat = fs.lstatSync(file)
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(file).sort()) include(file + '/' + name)
    } else if (stat.isFile()) {
      hash.update(file).update('\0').update(String(stat.size)).update('\0').update(fs.readFileSync(file))
    }
  }
  for (const root of ['backend', 'frontend']) {
    for (const file of fs.readdirSync(root).sort()) {
      if (/^(package(-lock)?\.json|tsconfig.*\.json|.*\.config\.(ts|js)|index\.html|\.env.*)$/.test(file))
        include(root + '/' + file)
    }
    include(root + '/src')
  }
  for (const dir of ['frontend/public','backend/dist','backend/public']) include(dir)
  return hash.digest('hex')
}
if (Number(process.versions.node.split('.')[0]) < 24 ||
    !['backend/node_modules/typescript/bin/tsc','frontend/node_modules/vite/bin/vite.js','backend/node_modules/express/package.json'].every(f=>fs.existsSync(f))) {
  console.error('Install Node.js 24 or newer and run Install-Lagoon.bat first.')
  process.exitCode = 2
} else if (process.argv.includes('--record')) {
  fs.writeFileSync(marker, fingerprint())
} else if (!fs.existsSync(marker) || !fs.existsSync('backend/public/index.html') ||
           !fs.existsSync('backend/dist/index.js') || fs.readFileSync(marker,'utf8') !== fingerprint()) {
  console.log('Lagoon build missing or outdated. Rebuilding...')
  process.exitCode = 1
}
