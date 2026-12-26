import React, {type ReactNode} from 'react'
import {Box, Text} from 'ink'
import {useTheme} from '../theme.js'

const frameButtonWidth = (label: string) => label.length + 4

export function FramedInput({
  title,
  width,
  button,
  buttonDim = false,
  children,
}: {
  title: string
  width: number
  button?: string
  buttonDim?: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const inner = width - 2
  const tail = Math.max(0, inner - title.length - 3)
  const buttonW = button ? frameButtonWidth(button) : 0
  const fillColor = buttonDim ? theme.gray : theme.accent ?? theme.primary
  const borderColor = theme.borderColor ?? theme.gray
  const titleColor = theme.titleColor ?? theme.primary
  const btnFg = theme.inverseButton ? undefined : theme.dark ?? '#09090b'
  return (
    <Box width={width + buttonW}>
      <Box flexDirection="column" width={width}>
        <Text>
          <Text color={borderColor} dimColor={theme.dimSecondary}>{'╭─ '}</Text>
          <Text color={titleColor}>{title}</Text>
          <Text color={borderColor} dimColor={theme.dimSecondary}>{` ${'─'.repeat(tail)}${button ? '─' : '╮'}`}</Text>
        </Text>
        <Box width={width} height={1} overflow="hidden">
          <Text color={borderColor} dimColor={theme.dimSecondary}>{'│ '}</Text>
          <Text color={theme.accent ?? theme.primary}>{`${theme.icons.active} `}</Text>
          <Box flexGrow={1} height={1} overflow="hidden">
            {children}
          </Box>
          {button ? null : <Text color={borderColor} dimColor={theme.dimSecondary}>{' │'}</Text>}
        </Box>
        <Text color={borderColor} dimColor={theme.dimSecondary}>{`╰${'─'.repeat(inner)}${button ? '─' : '╯'}`}</Text>
      </Box>
      {button ? (
        <Box flexDirection="column" width={buttonW}>
          <Text bold color={fillColor} dimColor={buttonDim && theme.dimSecondary}>{'▄'.repeat(buttonW)}</Text>
          <Text
            backgroundColor={theme.inverseButton ? undefined : fillColor}
            color={btnFg}
            inverse={theme.inverseButton && !buttonDim}
            dimColor={buttonDim && theme.dimSecondary}
            bold
          >{`  ${button}  `}</Text>
          <Text bold color={fillColor} dimColor={buttonDim && theme.dimSecondary}>{'▀'.repeat(buttonW)}</Text>
        </Box>
      ) : null}
    </Box>
  )
}
