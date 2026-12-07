# @orbcharts/theme-basic

Seventeen deeply readonly OrbCharts presets. Each includes light and dark colors, 20 categorical colors per mode, continuous scales, and trend colors.

```sh
npm i @orbcharts/core @orbcharts/theme-basic
```

```ts
import { OrbCharts } from '@orbcharts/core'
import { orionSpur, pulsar } from '@orbcharts/theme-basic'

const chart = new OrbCharts(document.querySelector('#chart')!, { theme: orionSpur })
chart.updateTheme({ colorScheme: 'dark' })
chart.forceReplaceTheme(pulsar)
```

A preset can be shared by any number of charts. `classic` starts with the original 10 colors from 4.x and adds 10 more before repeating. See the [theme catalog](https://bpbase.github.io/orbcharts/en/docs/guides/theming#palette-catalog) for all palettes.
