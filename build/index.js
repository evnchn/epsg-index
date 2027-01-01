import {join as pathJoin} from 'node:path'
import {mkdir, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {availableParallelism} from 'node:os'
import {exportsOf, list, shiftToWgs84} from './projinfo.js'

const kinds = {
	ProjectedCRS: 'CRS-PROJCRS',
	GeodeticCRS: 'CRS-GCENCRS',
	VerticalCRS: 'CRS-VERTCRS',
	CompoundCRS: 'CRS-COMPOUNDCRS',
	EngineeringCRS: 'CRS-ENGCRS',
	DerivedProjectedCRS: 'CRS-DRVDCRS',
	DerivedGeographicCRS: 'CRS-DRVDCRS',
}

const kindOf = ({type, coordinate_system: cs}) => {
	if (type === 'GeographicCRS') return cs.axis.length === 3 ? 'CRS-GEOG3DCRS' : 'CRS-GEOGCRS'
	if (!kinds[type]) throw new Error(`unknown type of CRS: ${type}`)
	return kinds[type]
}

const unitOf = ({coordinate_system: cs}) => {
	if (!cs) return null // compound
	const unit = cs.axis[0].unit
	const name = unit.name || unit
	return name === 'degree' ? 'degree (supplier to define representation)' : name
}

const {json: wgs84} = await exportsOf('EPSG:4326')

const describe = async (id) => {
	let {json, wkt, proj4} = await exportsOf(id)
	let accuracy = null

	const horizontal = json.components ? json.components[0] : json
	if (/^(Geographic|Projected)CRS$/.test(horizontal.type)) {
		const refTo = ({id, ...crs}) => id ? `${id.authority}:${id.code}` : JSON.stringify(crs)
		const shift = await shiftToWgs84(refTo(horizontal), refTo(horizontal.base_crs || horizontal))
		accuracy = shift.accuracy
		if (shift.transformation) {
			const bound = {
				type: 'BoundCRS',
				source_crs: horizontal,
				target_crs: wgs84,
				transformation: shift.transformation,
			}
			const crs = json.components
				? {...json, components: [bound, ...json.components.slice(1)]}
				: bound
			const res = await exportsOf(JSON.stringify(crs))
			if (proj4 && !res.proj4) throw new Error(`lost the proj4 string of ${id}`)
			wkt = res.wkt || wkt
			proj4 = res.proj4
		}
	}

	const {bbox: b} = json
	return {
		code: id.split(':')[1],
		kind: kindOf(json),
		name: json.name,
		wkt,
		proj4,
		bbox: b ? [b.north_latitude, b.west_longitude, b.south_latitude, b.east_longitude] : null,
		unit: unitOf(json),
		area: json.area || null,
		accuracy,
	}
}

const ids = new Map()
// Some codes exist in both registries. EPSG wins.
for (const id of [...await list('ESRI'), ...await list('EPSG')]) ids.set(id.split(':')[1], id)

const all = {}
const queue = [...ids.values()]
await Promise.all(Array.from({length: availableParallelism()}, async () => {
	while (queue.length) {
		const crs = await describe(queue.pop())
		all[crs.code] = crs
	}
}))

const dir = fileURLToPath(new URL('..', import.meta.url).href)
await mkdir(pathJoin(dir, 's'), {recursive: true})
for (const crs of Object.values(all)) {
	await writeFile(pathJoin(dir, 's', crs.code + '.json'), JSON.stringify(crs))
}
await writeFile(pathJoin(dir, 'all.json'), JSON.stringify(all))
console.log(`wrote ${Object.keys(all).length} CRSs`)
