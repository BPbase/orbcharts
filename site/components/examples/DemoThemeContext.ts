'use client'

import { createContext } from 'react'
import type { ThemePreset } from '@orbcharts/core'

/** Only the demo gallery provides a theme override. */
export const DemoThemeContext = createContext<ThemePreset | undefined>(undefined)
