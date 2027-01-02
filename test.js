// todo: use import assertions once they're supported by Node.js & ESLint
// https://github.com/tc39/proposal-import-assertions
import {createRequire} from 'module'
const require = createRequire(import.meta.url)

import test from 'tape'
import proj4 from 'proj4'

const epsg4326 = require('./s/4326.json')
const all = require('./all.json')

test('EPSG:4326 a.k.a WGS 84', (t) => {
	t.ok(epsg4326)
	t.equal(epsg4326.code, '4326')
	t.equal(epsg4326.kind, 'CRS-GEOGCRS')
	t.ok(epsg4326.name)
	t.ok(epsg4326.wkt)
	t.ok(epsg4326.proj4)
	t.ok(epsg4326.unit)
	t.ok(epsg4326.area)
	t.deepEqual(epsg4326.bbox, [90, -180, -90, 180])
	t.ok('accuracy' in epsg4326)

	t.end()
})

const looksValid = (t, cs) => {
	t.ok(cs)

	t.equal(typeof cs.code, 'string')
	t.ok(cs.code)
	t.equal(typeof cs.kind, 'string', cs.code)
	t.ok(cs.kind, cs.code)
	t.equal(typeof cs.name, 'string', cs.code)
	t.ok(cs.name, cs.code)

	if (cs.wkt) t.equal(typeof cs.wkt, 'string', cs.code)
	if (cs.proj4) t.equal(typeof cs.proj4, 'string', cs.code)

	if (cs.bbox) {
		t.ok(Array.isArray(cs.bbox), cs.code)
		t.equal(cs.bbox.length, 4, cs.code)
	}
	if (cs.unit) t.equal(typeof cs.unit, 'string', cs.code)
	if (cs.area) t.equal(typeof cs.area, 'string', cs.code)
	if (cs.accuracy) t.equal(typeof cs.accuracy, 'number', cs.code)
}

test('all', (t) => {
	for (let code in all) {
		looksValid(t, all[code])
	}
	t.end()
})

// Datum shifts come in several conventions, see build/helmert.js. Mixing them up
// still yields valid-looking strings, so check where known points end up.
const controlPoints = [
	// https://www.geodetic.gov.hk/transform/v2/?insys=hkgrid&e=836694.05&n=819069.80
	['2326', 'coordinate frame', [836694.05, 819069.8], [114.181009327, 22.310602434]],
	// centre of the Dutch grid, the tower in Amersfoort
	['28992', 'coordinate frame, in microradians', [155000, 463000], [5.38720621, 52.1551744]],
	// the following ones are computed using PROJ 9.8.1
	['5174', 'Molodensky-Badekas', [199927.927, 293827.493], [127.0, 36.145]],
	['6991', 'inverse', [193346.087, 585940.482], [34.93, 31.365]],
	['4197', 'two chained shifts', [13.54613949, 9.39574256], [13.545, 9.395]],
	['102482', 'south-orientated, no shift', [474, 3500826], [18.99500372, -31.63000432]],
	['2042', 'borrowed from the rest of the country', [687031.716, 830966.983], [-7.30466770, 7.51852392]],
]

test('proj4 strings put known points in the right place', (t) => {
	for (const [code, shift, coords, [lon, lat]] of controlPoints) {
		const [x, y] = proj4(all[code].proj4, 'WGS84', coords)
		const metres = Math.hypot((x - lon) * Math.cos(lat * Math.PI / 180), y - lat) * 111320
		t.ok(metres < 1, `EPSG:${code} (${shift}) is ${metres.toFixed(2)}m off`)
	}
	t.end()
})

// If a shift needs a grid file, a loud failure beats a place that is off by 170m.
test('proj4 strings that need a grid file give no result without it', (t) => {
	// 52°N 11°E in the grid of Thuringia
	const [x] = proj4(all['3396'].proj4, 'WGS84', [3637264, 5763510])
	t.ok(Number.isNaN(x))
	t.end()
})
