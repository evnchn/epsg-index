import {execFile} from 'node:child_process'
import {toHelmert, chain} from './helmert.js'

const run = (...args) => new Promise((resolve, reject) => {
	// An output format that can't express a CRS makes projinfo exit with an error,
	// but it still prints the others. Callers check for what they need.
	execFile('projinfo', args, {maxBuffer: 1 << 26}, (err, stdout, stderr) => {
		if (err && typeof err.code !== 'number') reject(err) // e.g. not installed
		else resolve({stdout, stderr})
	})
})

const section = (stdout, title) => {
	const lines = stdout.split('\n')
	const i = lines.indexOf(title)
	return i < 0 ? null : (lines[i + 1] || null)
}

const exportsOf = async (crs) => {
	const {stdout, stderr} = await run(crs, '-o', 'PROJ,WKT1_GDAL,PROJJSON', '--single-line')
	const json = section(stdout, 'PROJJSON:')
	if (!json) throw new Error(`projinfo can't describe ${crs.slice(0, 100)}: ${stderr}`)
	return {
		json: JSON.parse(json),
		wkt: section(stdout, 'WKT1:GDAL string:'),
		proj4: section(stdout, 'PROJ.4 string:'),
	}
}

const list = async (authority) => {
	const {stdout, stderr} = await run('--list-crs', 'allow_deprecated', '--authority', authority)
	const codes = stdout.split('\n').filter(Boolean).map(line => line.split(' ')[0])
	if (!codes.length) throw new Error(`projinfo lists no ${authority} CRSs: ${stderr}`)
	return codes
}

// The transformation to WGS 84 that PROJ ranks best, among those that `+towgs84`
// can express, i.e. without grid files.
const helmertToWgs84 = async (crs) => {
	const {stdout, stderr} = await run(
		'-s', crs, '-t', 'EPSG:4326',
		'--spatial-test', 'intersects',
		'-o', 'PROJJSON', '--single-line',
	)
	// Esri also has the Moon, Mars, etc.
	if (stderr.includes('do not belong to the same celestial body')) return {helmert: null, accuracy: null}
	if (!stdout.startsWith('Candidate operations found: ')) {
		throw new Error(`projinfo can't look up transformations of ${crs.slice(0, 100)}: ${stderr}`)
	}
	const candidates = stdout.split('\n').filter(l => l[0] === '{').map(l => JSON.parse(l))
	for (const op of candidates) {
		const steps = (op.steps || [op]).filter(s => s.type === 'Transformation').map(toHelmert)
		if (steps.includes(null)) continue
		return {
			helmert: steps.length ? steps.reduce(chain) : null,
			accuracy: op.accuracy ? Number(op.accuracy) : null,
		}
	}
	return {helmert: null, accuracy: null}
}

export {exportsOf, list, helmertToWgs84}
