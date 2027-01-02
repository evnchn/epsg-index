import {execFile} from 'node:child_process'
import {toHelmert, chain, toTransformation} from './helmert.js'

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

const transformationsToWgs84 = async (crs) => {
	const {stdout, stderr} = await run(
		'-s', crs, '-t', 'EPSG:4326',
		'--spatial-test', 'intersects',
		'-o', 'PROJJSON', '--single-line',
	)
	// Esri also has the Moon, Mars, etc.
	if (stderr.includes('do not belong to the same celestial body')) return []
	if (!stdout.startsWith('Candidate operations found: ')) {
		throw new Error(`projinfo can't look up transformations of ${crs.slice(0, 100)}: ${stderr}`)
	}
	return stdout.split('\n').filter(l => l[0] === '{').map(l => JSON.parse(l))
}

// The best ranked one that fits into `+towgs84`.
const findHelmert = (ops) => {
	for (const op of ops) {
		const steps = (op.steps || [op]).filter(s => s.type === 'Transformation').map(toHelmert)
		if (steps.includes(null)) continue
		return {
			transformation: steps.length ? toTransformation(steps.reduce(chain)) : null,
			accuracy: op.accuracy ? Number(op.accuracy) : null,
		}
	}
	return null
}

const findGrid = (ops) => {
	const op = ops.find(op => op.type === 'Transformation' && /^(NTv2|HORIZONTAL_SHIFT_GTIFF)$/.test(op.method.name))
	if (!op) return null
	return {
		transformation: {
			name: op.name,
			// the only grid method that PROJ exports as `+nadgrids`
			method: {name: 'NTv2', id: {authority: 'EPSG', code: 9615}},
			parameters: [{
				name: 'Latitude and longitude difference file',
				value: op.parameters[0].value,
				id: {authority: 'EPSG', code: 8656},
			}],
		},
		accuracy: Number(op.accuracy),
	}
}

// `datum` is the geographic CRS that `crs` is based on.
const shiftToWgs84 = async (crs, datum) => {
	const ops = await transformationsToWgs84(crs)
	const own = findHelmert(ops)
	if (own) return own

	// A shift made for another area is typically 10m off, none at all 200m. Not for
	// Esri's, some of which are on a datum that wasn't used there, e.g. Hawaii on NAD27.
	if (crs.startsWith('EPSG:')) {
		ops.push(...await transformationsToWgs84(datum))
		const borrowed = findHelmert(ops)
		if (borrowed) return {...borrowed, accuracy: null}
	}

	// Without the grid file, Proj4js returns NaN instead of a wrong place.
	return findGrid(ops) || {transformation: null, accuracy: null}
}

export {exportsOf, list, shiftToWgs84}
