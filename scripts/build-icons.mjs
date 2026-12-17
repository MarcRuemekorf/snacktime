// Draws the app icons in public/icons/ from the brand mark: three green bars
// on black, one per macro, which also read as the S of Snacktime.
//
//   node scripts/build-icons.mjs
//
// The PNGs are rendered with Playwright's Chromium (a dev dependency already),
// so they match the SVG exactly.

import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const GREEN = '#5be28a'
const BLACK = '#050505'

// The mark on a 200 × 200 grid, as in the design ("Brand mark: three bars").
const bars = `<g fill="${GREEN}">
  <rect x="72" y="37" width="100" height="34" rx="17"/>
  <rect x="28" y="83" width="144" height="34" rx="17"/>
  <rect x="28" y="129" width="100" height="34" rx="17"/>
</g>`

/** A rounded tile (browsers, Android); `square` fills it to the edges for systems that cut their own shape. */
const icon = ({ square = false, scale = 1 } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
<rect width="200" height="200" rx="${square ? 0 : 44}" fill="${BLACK}"/>
<g transform="translate(100 100) scale(${scale}) translate(-100 -100)">${bars}</g>
</svg>
`

const files = [
  { name: 'icon-192.png', size: 192, svg: icon() },
  { name: 'icon-512.png', size: 512, svg: icon() },
  // iOS rounds the corners itself.
  { name: 'apple-touch-icon.png', size: 180, svg: icon({ square: true }) },
  // Android may cut it to a circle: everything important within the middle 80%.
  { name: 'icon-maskable-512.png', size: 512, svg: icon({ square: true, scale: 0.8 }) },
]

writeFileSync('public/icons/icon.svg', icon())

const browser = await chromium.launch()
const page = await browser.newPage()
for (const { name, size, svg } of files) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  )
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: true })
  console.log(`public/icons/${name}`)
}
await browser.close()
