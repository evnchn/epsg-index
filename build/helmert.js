// A datum shift as `+towgs84` wants it: translation `t` in metres, rotations `r`
// in arc-seconds, scale `s` in ppm. The rotations follow the "position vector"
// convention. EPSG publishes many of them in the opposite "coordinate frame"
// convention; copying those without flipping the signs moves points by up to
// several hundred metres.

const arcsec = Math.PI / 180 / 3600
const ppm = 1e-6

const add = (a, b) => a.map((v, i) => v + b[i])
const negate = (a) => a.map(v => -v)

const rotateAndScale = ({r, s}, [x, y, z]) => {
	const [rx, ry, rz] = r.map(v => v * arcsec)
	return [
		x - rz * y + ry * z,
		rz * x + y - rx * z,
		-ry * x + rx * y + z,
	].map(v => v * (1 + s * ppm))
}

// Takes a PROJJSON transformation. Returns null if it isn't a 3- or 7-parameter shift.
const toHelmert = ({method, parameters}) => {
	const m = /^(Inverse of )?(Geocentric translations|Position Vector|Coordinate Frame|Molodensky-Badekas \((?:PV|CF))/.exec(method.name)
	if (!m) return null
	const [, inverse, type] = m

	const value = (name, unit = 1) => {
		const p = parameters.find(p => p.name === name)
		return p ? p.value * (p.unit.conversion_factor || 1) / unit : 0
	}
	const xyz = (suffix, unit) => ['X', 'Y', 'Z'].map(axis => value(`${axis}-axis ${suffix}`, unit))

	let t = xyz('translation')
	let r = xyz('rotation', arcsec)
	const s = value('Scale difference', ppm)
	if (/Coordinate Frame|CF/.test(type)) r = negate(r)
	if (/^Molodensky-Badekas/.test(type)) {
		// rotates around a pivot instead of the centre of the earth
		const pivot = [1, 2, 3].map(i => value(`Ordinate ${i} of evaluation point`))
		t = add(add(t, pivot), negate(rotateAndScale({r, s}, pivot)))
	}
	// Good to a few millimetres, because the shifts are small.
	return inverse ? {t: negate(t), r: negate(r), s: -s} : {t, r, s}
}

// first `a`, then `b`
const chain = (a, b) => ({
	t: add(rotateAndScale(b, a.t), b.t),
	r: add(a.r, b.r),
	s: a.s + b.s,
})

const toTransformation = ({t, r, s}) => {
	const param = (name, value, unit) => ({name, value: Number(value.toFixed(7)), unit})
	const angle = {type: 'AngularUnit', name: 'arc-second', conversion_factor: arcsec}
	const scale = {type: 'ScaleUnit', name: 'parts per million', conversion_factor: ppm}
	const axes = ['X', 'Y', 'Z']
	return {
		name: 'to WGS 84',
		method: {
			name: 'Position Vector transformation (geog2D domain)',
			id: {authority: 'EPSG', code: 9606},
		},
		parameters: [
			...axes.map((axis, i) => param(`${axis}-axis translation`, t[i], 'metre')),
			...axes.map((axis, i) => param(`${axis}-axis rotation`, r[i], angle)),
			param('Scale difference', s, scale),
		],
	}
}

export {toHelmert, chain, toTransformation}
