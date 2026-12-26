import React, {type ReactNode} from 'react'
import {Box, Text} from 'ink'
import {type ThemeBorderStyle, useTheme} from '../theme.js'

const TOP_BORDER: Record<ThemeBorderStyle, {left: string; horiz: string; right: string}> = {
  round: {left: '╭', horiz: '─', right: '╮'},
  single: {left: '┌', horiz: '─', right: '┐'},
  double: {left: '╔', horiz: '═', right: '╗'},
  bold: {left: '┏', horiz: '━', right: '┓'},
  singleDouble: {left: '╒', horiz: '═', right: '╕'},
  doubleSingle: {left: '╓', horiz: '─', right: '╖'},
  classic: {left: '+', horiz: '-', right: '+'},
}

export function Panel({title, width, children}: {title: string; width: number; children: ReactNode}) {
  const theme = useTheme()
  const {left, horiz, right} = TOP_BORDER[theme.borderStyle]
  const decorated = `${theme.titleDecor.left}${title}${theme.titleDecor.right}`
  const inner = width - 2
  const maxLen = Math.max(0, inner - 3)
  const displayTitle = decorated.length <= maxLen ? decorated : title.slice(0, maxLen)
  const tail = Math.max(0, inner - displayTitle.length - 3)
  const borderColor = theme.borderColor ?? theme.gray
  const titleColor = theme.titleColor ?? theme.primary

  return (
    <Box flexDirection="column" width={width}>
      <Text>
        <Text color={borderColor} dimColor={theme.dimSecondary}>{`${left}${horiz} `}</Text>
        <Text color={titleColor} bold={Boolean(theme.titleColor)}>{displayTitle}</Text>
        <Text color={borderColor} dimColor={theme.dimSecondary}>{` ${horiz.repeat(tail)}${right}`}</Text>
      </Text>
      <Box
        width={width}
        borderStyle={theme.borderStyle}
        borderColor={borderColor}
        borderDimColor={theme.dimSecondary}
        borderBackgroundColor={theme.background}
        borderTop={false}
        flexDirection="column"
        paddingX={2}
      >
        {children}
      </Box>
    </Box>
  )
}
