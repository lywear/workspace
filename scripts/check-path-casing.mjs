import { execFileSync } from 'node:child_process'

const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' })
const known = new Map()
for (const path of paths.split('\0').filter(Boolean)) {
  const segments = path.split('/')
  for (let i = 1; i <= segments.length; i++) {
    const prefix = segments.slice(0, i).join('/')
    const folded = prefix.toLowerCase()
    const previous = known.get(folded)
    if (previous && previous !== prefix) {
      console.error(`Case-insensitive path conflict: ${previous} and ${prefix}`)
      process.exitCode = 1
    }
    known.set(folded, prefix)
  }
}
