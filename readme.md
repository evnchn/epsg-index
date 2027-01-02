# epsg-index

**A machine-readable index of [all EPSG coordinate systems](https://epsg.io/?q=).** Similar to [`epsg`](https://github.com/stevage/epsg) and [`node-proj4js-defs`](https://github.com/yuletide/node-proj4js-defs), but kept up to date (so far). Like [`python-epsg`](https://github.com/geo-data/python-epsg#python-epsg), but in JavaScript/JSON.

[![npm version](https://img.shields.io/npm/v/epsg-index.svg)](https://www.npmjs.com/package/epsg-index)
![ISC-licensed](https://img.shields.io/github/license/derhuerst/epsg-index.svg)
![minimum Node.js version](https://img.shields.io/node/v/epsg-index.svg)
[![support me via GitHub Sponsors](https://img.shields.io/badge/support%20me-donate-fa7664.svg)](https://github.com/sponsors/derhuerst)
[![chat with me on Twitter](https://img.shields.io/badge/chat%20with%20me-on%20Twitter-1da1f2.svg)](https://twitter.com/derhuerst)


## Installing

```shell
npm install epsg-index
```


## Usage

```js
// use import assertions once they're supported by Node.js & ESLint
// https://github.com/tc39/proposal-import-assertions
import {createRequire} from 'module'
const require = createRequire(import.meta.url)

const epsg4326 = require('epsg-index/s/4326.json')

console.log(epsg4326)
```

```js
{
	code: '4326',
	kind: 'CRS-GEOGCRS',
	name: 'WGS 84',
	wkt: 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563,AUTHORITY["EPSG","7030"]],AUTHORITY["EPSG","6326"]],PRIMEM["Greenwich",0,AUTHORITY["EPSG","8901"]],UNIT["degree",0.0174532925199433,AUTHORITY["EPSG","9122"]],AUTHORITY["EPSG","4326"]]',
	proj4: '+proj=longlat +datum=WGS84 +no_defs',
	bbox: [90, -180, -90, 180],
	unit: 'degree (supplier to define representation)',
	area: 'World.',
	accuracy: null
}
```

You can also load all coordinate systems (`5mb` of data):

```js
const all = require('epsg-index/all.json')

console.log(all['4326'])
```


The data comes from the database that [PROJ](https://proj.org/) ships with, which contains the EPSG registry and Esri's additions to it.

The `proj4` strings are meant to work with [Proj4js](http://proj4js.org/). If a coordinate system needs a datum shift, `+towgs84` has the one that PROJ ranks best among those that don't need a grid file, and `accuracy` is its accuracy in metres. `+towgs84` fits one shift per coordinate system, so in countries that use several regional ones, expect to be off by up to tens of metres. If PROJ only has shifts for other areas of the same datum, `+towgs84` has one of those and `accuracy` is `null`, except for Esri's systems, which then have no shift.

Some datums, e.g. NAD27(CGQ77), only have grid files. Their strings contain `+nadgrids=<file>` and give `NaN` until you [load that file](https://github.com/proj4js/proj4js#grid-based-datum-adjustments) from [cdn.proj.org](https://cdn.proj.org/).


## Related

- [`transform-coordinates`](https://github.com/derhuerst/transform-coordinates) – Transform coordinates from one coordinate system to another. Built on top of `epsg-index`.
- [python-epsg](https://github.com/geo-data/python-epsg) – A Python API to the EPSG Geodetic Parameter Dataset.


## Building

`npm run build` needs the `projinfo` command of PROJ 9.4, e.g. from `apt install proj-bin` on Ubuntu 24.04. Newer versions write some of Esri's South African systems using `+axis=wsu`, which Proj4js ignores by default, so `npm test` fails with them.


## Contributing

If you have a question or have difficulties using `epsg-index`, please double-check your code and setup first. If you think you have found a bug or want to propose a feature, refer to [the issues page](https://github.com/derhuerst/epsg-index/issues).
